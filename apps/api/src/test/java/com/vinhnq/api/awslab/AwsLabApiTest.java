package com.vinhnq.api.awslab;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.awslab.application.AwsLabCatalog;
import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * AWS labs through the real security chain and Postgres: the aws_labs flag gate, the AWS pool of the code_job queue
 * (kind, capacity, position + ETA), grading of a recorded emulator run, the Pro gate and the model solution. The
 * runner is simulated by writing the raw result recorded from the real sandbox into code_job.
 */
class AwsLabApiTest extends IntegrationTestSupport {

	static final String FREE = "s3-versioning";

	static final String PRO = "sqs-dlq";

	@Autowired
	AwsLabCatalog catalog;

	@Autowired
	JsonMapper json;

	@BeforeEach
	void awsRunnerOnline() {
		jdbc.update("""
				insert into code_runner (id, slots, busy, aws_slots, aws_busy) values ('aws-test-runner', 1, 0, 1, 0)
				on conflict (id) do update set seen_at = now(), slots = 1, aws_slots = 1
				""");
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("update code_job set status = 'FAILED' where status in ('QUEUED', 'RUNNING')");
		jdbc.update("delete from code_runner where id = 'aws-test-runner'");
	}

	JsonNode body(ResultActions actions) throws Exception {
		return json.readTree(actions.andReturn().getResponse().getContentAsString());
	}

	ResultActions runScript(AppUser user, String slug, String script) throws Exception {
		return mvc.perform(post("/api/aws-labs/" + slug + "/runs").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("script", script))));
	}

	/** Plays the runner: claims the job and stores the raw result recorded from the real sandbox. */
	void finish(UUID job, AwsLab lab, String variant) throws Exception {
		RawRun raw = AwsLabContentTest.fixture(lab, variant);
		jdbc.update("""
				update code_job set status = 'DONE', result = ?::jsonb, runner_id = 'aws-test-runner',
				    claimed_at = created_at + interval '2 seconds', finished_at = created_at + interval '9 seconds'
				where id = ?
				""", json.writeValueAsString(raw), job);
	}

	@Test
	void givenAMemberWithoutTheFlag_whenTheyOpenAwsLabs_then404AsIfItDidNotExist() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/aws-labs").with(signedInAs(member))).andExpect(status().isNotFound());
		runScript(member, FREE, "aws s3 ls").andExpect(status().isNotFound());
		mvc.perform(get("/api/aws-labs")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenTheOwner_whenListAndDetailOpened_thenTenLabsAndNoProbesOrSolutionLeak() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		mvc.perform(get("/api/aws-labs").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(10))
			.andExpect(jsonPath("$.items[0].slug").value(FREE))
			.andExpect(jsonPath("$.items[0].access").value("FREE"));
		AwsLab lab = catalog.find(FREE).orElseThrow();
		String detail = mvc.perform(get("/api/aws-labs/" + FREE).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.checks.length()").value(lab.checks().size()))
			.andExpect(jsonPath("$.starter").value(lab.starter()))
			.andExpect(jsonPath("$.passed").value(false))
			.andExpect(jsonPath("$.takeaway").doesNotExist())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(detail).doesNotContain(lab.probes().get(1), "put-public-access-block --bucket sr-lab-assets \\");
		mvc.perform(get("/api/aws-labs/" + FREE + "/solution").with(signedInAs(owner))).andExpect(status().isForbidden());
	}

	@Test
	void givenTheOwner_whenTheSolutionRuns_thenQueuedWithAnEtaThenGradedAllPassedAndTheSolutionOpens() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AwsLab lab = catalog.find(FREE).orElseThrow();
		JsonNode queued = body(runScript(owner, FREE, lab.solution()).andExpect(status().isOk())
			.andExpect(jsonPath("$.phase").value("QUEUED"))
			.andExpect(jsonPath("$.position").value(0))
			.andExpect(jsonPath("$.result").doesNotExist()));
		assertThat(queued.get("etaSeconds").asLong()).isPositive();
		UUID job = UUID.fromString(queued.get("id").asString());
		assertThat(jdbc.queryForObject("select kind from code_job where id = ?", String.class, job)).isEqualTo("AWS_CLI");
		assertThat(jdbc.queryForObject("select time_ms from code_job where id = ?", Integer.class, job)).isEqualTo(120_000);
		assertThat(jdbc.queryForObject("select cardinality(inputs) from code_job where id = ?", Integer.class, job))
			.isEqualTo(lab.probes().size());

		// One run in flight per member, shared with code runs.
		runScript(owner, FREE, lab.solution()).andExpect(status().isTooManyRequests());

		finish(job, lab, "solution");
		mvc.perform(get("/api/aws-labs/runs/" + job).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.phase").value("DONE"))
			.andExpect(jsonPath("$.result.passed").value(true))
			.andExpect(jsonPath("$.result.checks.length()").value(lab.checks().size()))
			.andExpect(jsonPath("$.solutionUnlocked").value(true));
		assertThat(jdbc.queryForObject("select passed from aws_lab_run where id = ?", Boolean.class, job)).isTrue();
		assertThat(jdbc.queryForObject("select run_ms from aws_lab_run where id = ?", Integer.class, job)).isEqualTo(7000);

		mvc.perform(get("/api/aws-labs/" + FREE + "/solution").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.solution").value(lab.solution()));
		mvc.perform(get("/api/aws-labs/" + FREE).with(signedInAs(owner)))
			.andExpect(jsonPath("$.passed").value(true))
			.andExpect(jsonPath("$.takeaway.vi").exists())
			.andExpect(jsonPath("$.lastScript").value(lab.solution()))
			.andExpect(jsonPath("$.lastRun.result.passed").value(true));
		mvc.perform(get("/api/admin/aws-labs/stats").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.days[0].runs").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
			.andExpect(jsonPath("$.labs[?(@.lab == '" + FREE + "')].passed").exists());
	}

	@Test
	void givenTheStarterRuns_whenGraded_thenNotPassedWithWhatFailedAndNoSolution() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AwsLab lab = catalog.find(FREE).orElseThrow();
		UUID job = UUID.fromString(body(runScript(owner, FREE, lab.starter())).get("id").asString());
		finish(job, lab, "starter");
		mvc.perform(get("/api/aws-labs/runs/" + job).with(signedInAs(owner)))
			.andExpect(jsonPath("$.phase").value("DONE"))
			.andExpect(jsonPath("$.result.passed").value(false))
			.andExpect(jsonPath("$.result.checks[?(@.id == 'bucket')].passed").value(true))
			.andExpect(jsonPath("$.result.checks[?(@.id == 'versioning')].passed").value(false))
			.andExpect(jsonPath("$.solutionUnlocked").value(false));
	}

	@Test
	void givenAMemberWithoutPro_whenTheFeatureIsLaunched_thenLabOneRunsAndProLabsAreLocked() throws Exception {
		setFlag("aws_labs", "MEMBER");
		AppUser member = existingUser();
		mvc.perform(get("/api/aws-labs").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.slug == '" + FREE + "')].locked").value(false))
			.andExpect(jsonPath("$.items[?(@.slug == '" + PRO + "')].locked").value(true));
		mvc.perform(get("/api/aws-labs/" + PRO).with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.locked").value(true));
		runScript(member, PRO, "aws sqs list-queues").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		runScript(member, FREE, "aws s3 ls").andExpect(status().isOk()).andExpect(jsonPath("$.phase").value("QUEUED"));
	}

	@Test
	void givenALockedLab_whenAMemberWithoutProOpensIt_thenOnlyItsNameAndSummaryLeaveTheApi() throws Exception {
		setFlag("aws_labs", "MEMBER");
		AppUser member = existingUser();
		mvc.perform(get("/api/aws-labs/" + FREE).with(signedInAs(member)))
			.andExpect(jsonPath("$.locked").value(false))
			.andExpect(jsonPath("$.task.vi").isNotEmpty())
			.andExpect(jsonPath("$.hints").isNotEmpty());
		for (AwsLab lab : catalog.all().stream().filter(l -> l.access() == AwsLab.Access.PRO).toList()) {
			String body = mvc.perform(get("/api/aws-labs/" + lab.slug()).with(signedInAs(member)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.summary.vi").value(lab.summary().vi()))
				.andExpect(jsonPath("$.task").doesNotExist())
				.andExpect(jsonPath("$.starter").value(""))
				.andExpect(jsonPath("$.hints").isEmpty())
				.andExpect(jsonPath("$.checks").isEmpty())
				.andExpect(jsonPath("$.lastRun").doesNotExist())
				.andReturn()
				.getResponse()
				.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
			lab.hints().forEach(hint -> assertThat(body).doesNotContain(hint.en()));
		}
	}

	@Test
	void givenNoRunnerWithAnAwsSlot_whenAMemberRuns_then503() throws Exception {
		jdbc.update("update code_runner set aws_slots = 0");
		AppUser owner = existingUser(SystemRole.OWNER);
		runScript(owner, FREE, "aws s3 ls").andExpect(status().isServiceUnavailable());
		assertThat(jdbc.queryForObject("select count(*) from aws_lab_run where user_id = ?", Long.class, owner.id()))
			.isZero();
	}

	@Test
	void givenATerraformLab_whenQueued_thenTheJobIsAwsTfWithTheLongerLimit() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		UUID job = UUID.fromString(
				body(runScript(owner, "tf-s3-versioning", "resource \"aws_s3_bucket\" \"b\" {}")).get("id").asString());
		assertThat(jdbc.queryForObject("select kind from code_job where id = ?", String.class, job)).isEqualTo("AWS_TF");
		assertThat(jdbc.queryForObject("select time_ms from code_job where id = ?", Integer.class, job)).isEqualTo(240_000);
	}

}
