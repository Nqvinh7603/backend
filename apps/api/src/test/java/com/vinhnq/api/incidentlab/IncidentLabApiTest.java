package com.vinhnq.api.incidentlab;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.incidentlab.application.IncidentLabCatalog;
import com.vinhnq.api.incidentlab.domain.IncidentLab;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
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
 * Incident labs through the real security chain and Postgres: owner-only gate, attempt lifecycle (start / hints / root
 * cause / verify through the code_job queue / resolve / abandon), scoring and what never leaks before it should.
 * The runner is simulated by writing its raw result into code_job, like CodeRunTest does.
 */
class IncidentLabApiTest extends IntegrationTestSupport {

	static final String SLUG = "checkout-pool-exhaustion";

	static final String EDITABLE = "src/main/java/com/shop/checkout/CheckoutService.java";

	@Autowired
	IncidentLabCatalog catalog;

	@Autowired
	JsonMapper json;

	@BeforeEach
	void runnerOnline() {
		jdbc.update("""
				insert into code_runner (id, slots, busy) values ('test-runner', 2, 0)
				on conflict (id) do update set seen_at = now(), slots = 2
				""");
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("update code_job set status = 'FAILED' where status in ('QUEUED', 'RUNNING')");
	}

	IncidentLab lab() {
		return catalog.find(SLUG).orElseThrow();
	}

	JsonNode body(ResultActions actions) throws Exception {
		return json.readTree(actions.andReturn().getResponse().getContentAsString());
	}

	ResultActions postJson(AppUser user, String path, Object body) throws Exception {
		return mvc.perform(post(path).with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

	String start(AppUser owner) throws Exception {
		return body(postJson(owner, "/api/incident-labs/" + SLUG + "/attempts", Map.of()).andExpect(status().isOk()))
			.get("id")
			.asString();
	}

	/** Queues a verification and plays the runner: every check reports {@code pass} with a valid (or forged) token. */
	JsonNode verify(AppUser owner, String attempt, boolean pass, boolean forged) throws Exception {
		JsonNode queued = body(postJson(owner, "/api/incident-labs/attempts/" + attempt + "/verifications",
				Map.of("files", List.of(Map.of("path", EDITABLE, "content", lab().solution().get(EDITABLE)))))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.status").value("QUEUED"))
			.andExpect(jsonPath("$.result").doesNotExist()));
		UUID job = UUID.fromString(queued.get("id").asString());
		String nonce = jdbc.queryForObject("select nonce from incident_lab_run where job_id = ?", String.class, job);
		List<Map<String, Object>> tests = lab().checks().stream().map(c -> {
			String token = forged ? "f".repeat(24) : VerifyGrader.token(nonce, c.id(), pass);
			String stdout = "@@CHECK " + c.id() + " " + (pass ? "PASS" : "FAIL") + " " + token + " detail of " + c.id();
			return Map.<String, Object>of("exit", 0, "timeMs", 700, "memoryKb", 50000, "timedOut", false,
					"outputExceeded", false, "stdout", stdout, "stderr", "");
		}).toList();
		String result = json.writeValueAsString(Map.of("bootId", "b", "compile",
				Map.of("ok", true, "timeMs", 900, "timedOut", false, "output", ""), "tests", tests));
		jdbc.update("update code_job set status = 'DONE', result = ?::jsonb, runner_id = 'test-runner', finished_at = now() where id = ?",
				result, job);
		return body(mvc.perform(get("/api/incident-labs/attempts/" + attempt + "/verifications/" + job).with(signedInAs(owner)))
			.andExpect(status().isOk()));
	}

	@Test
	void givenOwner_whenListDetailAndTelemetryOpened_thenNoAnswerKeyLeaks() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);

		mvc.perform(get("/api/incident-labs").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(catalog.all().size()))
			.andExpect(jsonPath("$.items[?(@.slug == '" + SLUG + "')].attempts").value(0));

		String detail = mvc.perform(get("/api/incident-labs/" + SLUG).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.alert.severity").value("SEV2"))
			.andExpect(jsonPath("$.files.length()").value(lab().files().size()))
			.andExpect(jsonPath("$.checks.length()").value(3))
			.andExpect(jsonPath("$.rootCause.options.length()").value(5))
			.andExpect(jsonPath("$.attempt").doesNotExist())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(detail).doesNotContain("\"correct\"", "explanation", lab().rootCause().explanation().en(),
				lab().hints().getFirst().en(), "@@CHECK", "public class Main", lab().postmortem().en().substring(0, 40),
				"Fix (INC-2311)");

		mvc.perform(get("/api/incident-labs/" + SLUG + "/telemetry").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.metrics.panels.length()").value(7))
			.andExpect(jsonPath("$.logs.entries[0].level").exists());
	}

	@Test
	void givenMemberProOrAdmin_whenTheyOpenAnything_then404AsIfItDidNotExist() throws Exception {
		AppUser member = existingUser();
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", pro.id());
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);

		for (AppUser user : List.of(member, pro, admin)) {
			mvc.perform(get("/api/incident-labs").with(signedInAs(user))).andExpect(status().isNotFound());
			mvc.perform(get("/api/incident-labs/" + SLUG).with(signedInAs(user))).andExpect(status().isNotFound());
			mvc.perform(get("/api/incident-labs/" + SLUG + "/telemetry").with(signedInAs(user)))
				.andExpect(status().isNotFound());
			postJson(user, "/api/incident-labs/" + SLUG + "/attempts", Map.of()).andExpect(status().isNotFound());
			postJson(user, "/api/incident-labs/attempts/" + attempt + "/hints", Map.of()).andExpect(status().isNotFound());
			mvc.perform(get("/api/auth/session").with(signedInAs(user)))
				.andExpect(jsonPath("$.incidentLabs").value(false));
			mvc.perform(get("/api/me").with(signedInAs(user))).andExpect(jsonPath("$.features.incidentLabs").value(false));
		}
		mvc.perform(get("/api/incident-labs")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/incident-labs/" + SLUG)).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/auth/session").with(signedInAs(owner))).andExpect(jsonPath("$.incidentLabs").value(true));
		mvc.perform(get("/api/me").with(signedInAs(owner))).andExpect(jsonPath("$.features.incidentLabs").value(true));
		assertThat(jdbc.queryForObject("select count(*) from incident_lab_attempt where user_id in (?, ?, ?)",
				Integer.class, member.id(), pro.id(), admin.id())).isZero();
	}

	@Test
	void givenAnAttempt_whenStartedTwice_thenTheSameAttemptResumes() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String first = start(owner);

		assertThat(start(owner)).isEqualTo(first);
		mvc.perform(get("/api/incident-labs/" + SLUG).with(signedInAs(owner)))
			.andExpect(jsonPath("$.attempt.id").value(first))
			.andExpect(jsonPath("$.attempt.status").value("ACTIVE"))
			.andExpect(jsonPath("$.attempt.now").exists());
		mvc.perform(get("/api/incident-labs").with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[?(@.slug == '" + SLUG + "')].active").value(true));
	}

	@Test
	void givenAnAttempt_whenHintsRevealed_thenOneAtATimeAndAtMostThree() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);
		String path = "/api/incident-labs/attempts/" + attempt + "/hints";

		postJson(owner, path, Map.of()).andExpect(status().isOk())
			.andExpect(jsonPath("$.hintsUsed").value(1))
			.andExpect(jsonPath("$.hints.length()").value(1))
			.andExpect(jsonPath("$.hints[0].en").value(lab().hints().get(0).en()));
		postJson(owner, path, Map.of()).andExpect(jsonPath("$.hints.length()").value(2));
		postJson(owner, path, Map.of()).andExpect(jsonPath("$.hints[2].vi").value(lab().hints().get(2).vi()));
		postJson(owner, path, Map.of()).andExpect(status().isConflict());
	}

	@Test
	void givenAnAttempt_whenTheRootCauseIsAnswered_thenGradedOnceWithTheExplanation() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);
		String path = "/api/incident-labs/attempts/" + attempt + "/root-cause";

		postJson(owner, path, Map.of("option", "nope")).andExpect(status().isBadRequest());
		postJson(owner, path, Map.of("option", "pool-too-small")).andExpect(status().isOk())
			.andExpect(jsonPath("$.rootCause.chosen").value("pool-too-small"))
			.andExpect(jsonPath("$.rootCause.correct").value(false))
			.andExpect(jsonPath("$.rootCause.correctOption").value("http-in-tx"))
			.andExpect(jsonPath("$.rootCause.explanation.en").value(lab().rootCause().explanation().en()))
			.andExpect(jsonPath("$.rootCause.wrong.length()").value(lab().rootCause().options().size() - 1))
			.andExpect(jsonPath("$.rootCause.wrong['pool-too-small'].vi")
				.value(lab().rootCause().wrongReasons().get("pool-too-small").vi()))
			.andExpect(jsonPath("$.rootCause.wrong['http-in-tx']").doesNotExist());
		postJson(owner, path, Map.of("option", "http-in-tx")).andExpect(status().isConflict());
	}

	@Test
	void givenAVerification_whenTheRunnerReportsValidVerdicts_thenTheAttemptIsFixedAndCanBeResolvedWithAScore()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);
		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/hints", Map.of()).andExpect(status().isOk());

		JsonNode failing = verify(owner, attempt, false, false);
		assertThat(failing.get("status").asString()).isEqualTo("DONE");
		assertThat(failing.get("result").get("fixed").asBoolean()).isFalse();
		assertThat(failing.get("attempt").get("fixedAt").isNull()).isTrue();

		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/resolve", Map.of()).andExpect(status().isConflict());
		mvc.perform(get("/api/incident-labs/attempts/" + attempt + "/result").with(signedInAs(owner)))
			.andExpect(status().isConflict());

		JsonNode passing = verify(owner, attempt, true, false);
		assertThat(passing.get("result").get("fixed").asBoolean()).isTrue();
		assertThat(passing.get("result").get("checks").get(1).get("detail").asString()).isEqualTo("detail of load");
		assertThat(passing.get("attempt").get("fixedAt").isNull()).isFalse();
		assertThat(passing.get("attempt").get("verifyRuns").asInt()).isEqualTo(2);
		String job = jdbc.queryForObject("select exercise from code_job where id = ?", String.class,
				UUID.fromString(passing.get("id").asString()));
		assertThat(job).isEqualTo("incident:" + SLUG);

		// Fixed but not answered yet.
		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/resolve", Map.of()).andExpect(status().isConflict());
		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/root-cause", Map.of("option", "http-in-tx"))
			.andExpect(status().isOk());

		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/resolve", Map.of()).andExpect(status().isOk())
			.andExpect(jsonPath("$.attempt.status").value("RESOLVED"))
			.andExpect(jsonPath("$.score.total").value(97))
			.andExpect(jsonPath("$.score.rootCause").value(30))
			.andExpect(jsonPath("$.score.fix").value(40))
			.andExpect(jsonPath("$.score.time").value(20))
			.andExpect(jsonPath("$.score.hints").value(7))
			.andExpect(jsonPath("$.postmortem.en").value(lab().postmortem().en()))
			.andExpect(jsonPath("$.solution[0].path").value(EDITABLE))
			.andExpect(jsonPath("$.related.length()").value(lab().related().size()));

		// Over: no more hints, answers or verifications; a new start opens a new attempt.
		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/hints", Map.of()).andExpect(status().isConflict());
		assertThat(start(owner)).isNotEqualTo(attempt);
		mvc.perform(get("/api/incident-labs").with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[?(@.slug == '" + SLUG + "')].best").value(97))
			.andExpect(jsonPath("$.items[?(@.slug == '" + SLUG + "')].attempts").value(2));
	}

	@Test
	void givenForgedVerdictLines_whenGraded_thenTheAttemptIsNotFixed() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);

		JsonNode forged = verify(owner, attempt, true, true);

		assertThat(forged.get("result").get("fixed").asBoolean()).isFalse();
		assertThat(forged.get("attempt").get("fixedAt").isNull()).isTrue();
	}

	@Test
	void givenAVerification_whenItSendsAReadOnlyOrUnknownFile_then400AndNothingQueued() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);
		String path = "/api/incident-labs/attempts/" + attempt + "/verifications";

		postJson(owner, path, Map.of("files", List.of(Map.of("path", "src/main/java/com/shop/CheckoutApplication.java",
				"content", "class X {}")))).andExpect(status().isBadRequest());
		postJson(owner, path, Map.of("files", List.of(Map.of("path", "Evil.java", "content", "class X {}"))))
			.andExpect(status().isBadRequest());
		postJson(owner, path, Map.of("files", List.of(Map.of("path", EDITABLE, "content", "x".repeat(33 * 1024)))))
			.andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select count(*) from code_job where user_id = ?", Integer.class, owner.id()))
			.isZero();
	}

	@Test
	void givenAnAttempt_whenAbandoned_thenScoreZeroAndThePostmortemOpens() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);

		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/abandon", Map.of()).andExpect(status().isOk())
			.andExpect(jsonPath("$.attempt.status").value("ABANDONED"))
			.andExpect(jsonPath("$.score.total").value(0))
			.andExpect(jsonPath("$.postmortem.vi").value(lab().postmortem().vi()));
		mvc.perform(get("/api/incident-labs/attempts/" + attempt + "/result").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.score.total").value(0));
		postJson(owner, "/api/incident-labs/attempts/" + attempt + "/abandon", Map.of()).andExpect(status().isConflict());
	}

	@Test
	void givenAnotherMembersAttempt_whenTouched_then404() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser otherOwner = existingUser(SystemRole.OWNER);
		String attempt = start(owner);

		postJson(otherOwner, "/api/incident-labs/attempts/" + attempt + "/hints", Map.of()).andExpect(status().isNotFound());
		postJson(otherOwner, "/api/incident-labs/attempts/" + attempt + "/abandon", Map.of())
			.andExpect(status().isNotFound());
		mvc.perform(get("/api/incident-labs/attempts/" + attempt + "/result").with(signedInAs(otherOwner)))
			.andExpect(status().isNotFound());
	}

	// --- plan check (flag opened to members; Free 1 trial lab, Pro 3, staff all) --------------------------------------

	ResultActions startLab(AppUser user, String slug) throws Exception {
		return postJson(user, "/api/incident-labs/" + slug + "/attempts", Map.of());
	}

	@Test
	void givenFreeMember_whenFirstLabStarted_thenTrialSpent_secondLabLocked_firstStaysOpen() throws Exception {
		setFlag("incident_labs", "MEMBER");
		AppUser member = existingUser();
		String other = catalog.all().stream().map(IncidentLab::slug).filter(s -> !s.equals(SLUG)).findFirst().orElseThrow();

		mvc.perform(get("/api/incident-labs").with(signedInAs(member))).andExpect(status().isOk());
		// Opening a lab spends nothing: both are still open before anything is started.
		mvc.perform(get("/api/incident-labs/" + other).with(signedInAs(member))).andExpect(status().isOk());
		mvc.perform(get("/api/incident-labs/" + SLUG).with(signedInAs(member))).andExpect(status().isOk());
		String attempt = body(startLab(member, SLUG).andExpect(status().isOk())).get("id").asString();
		postJson(member, "/api/incident-labs/attempts/" + attempt + "/hints", Map.of()).andExpect(status().isOk());

		mvc.perform(get("/api/incident-labs/" + other).with(signedInAs(member)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("max_required"));
		mvc.perform(get("/api/incident-labs/" + other + "/telemetry").with(signedInAs(member)))
			.andExpect(status().isForbidden());
		startLab(member, other).andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("max_required"));

		// Reopening and resuming the started lab spends nothing.
		mvc.perform(get("/api/incident-labs/" + SLUG).with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.attempt.id").value(attempt));
		mvc.perform(get("/api/incident-labs/" + SLUG + "/telemetry").with(signedInAs(member))).andExpect(status().isOk());
		assertThat(body(startLab(member, SLUG).andExpect(status().isOk())).get("id").asString()).isEqualTo(attempt);
		assertThat(jdbc.queryForObject("select count(*) from incident_lab_attempt where user_id = ?", Integer.class,
				member.id())).isEqualTo(1);
	}

	@Test
	void givenProMember_whenThreeLabsStarted_thenTheFourthIsLocked() throws Exception {
		setFlag("incident_labs", "MEMBER");
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", pro.id());
		List<String> slugs = catalog.all().stream().map(IncidentLab::slug).toList();

		for (int i = 0; i < 3; i++) {
			startLab(pro, slugs.get(i)).andExpect(status().isOk());
		}
		mvc.perform(get("/api/incident-labs/" + slugs.get(3)).with(signedInAs(pro))).andExpect(status().isForbidden());
		startLab(pro, slugs.get(3)).andExpect(status().isForbidden());
		mvc.perform(get("/api/incident-labs/" + slugs.get(2)).with(signedInAs(pro))).andExpect(status().isOk());
	}

	@Test
	void givenStaff_whenEveryLabStarted_thenNoneIsLocked() throws Exception {
		setFlag("incident_labs", "MEMBER");
		AppUser admin = existingUser(SystemRole.ADMIN);

		for (IncidentLab l : catalog.all()) {
			mvc.perform(get("/api/incident-labs/" + l.slug()).with(signedInAs(admin))).andExpect(status().isOk());
			startLab(admin, l.slug()).andExpect(status().isOk());
		}
	}

}
