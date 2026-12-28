package com.vinhnq.api.coderun.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.application.ExerciseCatalog;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.TestCase;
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
 * Given a member and a runner that has sent a heartbeat, When they queue runs, Then limits hold (in Postgres),
 * only inputs reach the queue, and grading never shows a hidden test's data.
 */
class CodeRunTest extends IntegrationTestSupport {

	static final String SLUG = "bat-bien-equals-hashcode-va-final";

	/** A free fix-ai exercise: any member may run it. */
	static final String FREE = "sua-ai-phan-trang-lech-mot";

	@Autowired
	ExerciseCatalog catalog;

	@Autowired
	CodeRunService runs;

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

	/** Running code is part of Pro: the runs below are made by a member with an active entitlement. */
	AppUser proUser() {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'code runner test')", user.id());
		return user;
	}

	Exercise exercise() {
		return catalog.find(SLUG).orElseThrow();
	}

	ResultActions submit(AppUser user, String mode, String source) throws Exception {
		return submit(user, SLUG, mode, source);
	}

	ResultActions submit(AppUser user, String slug, String mode, String source) throws Exception {
		return mvc.perform(post("/api/code/runs").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("exercise", slug, "mode", mode, "source", source))));
	}

	UUID queued(AppUser user, String mode) throws Exception {
		return queued(user, SLUG, mode);
	}

	UUID queued(AppUser user, String slug, String mode) throws Exception {
		String body = submit(user, slug, mode, catalog.find(slug).orElseThrow().starter()).andExpect(status().isAccepted())
			.andExpect(jsonPath("$.status").value("QUEUED"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		return UUID.fromString(json.readTree(body).get("id").asString());
	}

	/** What a runner does when it finishes: raw facts into code_job.result. */
	void finish(UUID id, List<String> stdouts, boolean compiled, String compileOutput) throws Exception {
		List<Map<String, Object>> tests = stdouts.stream()
			.map(out -> Map.<String, Object>of("exit", 0, "timeMs", 40, "memoryKb", 30000, "timedOut", false,
					"outputExceeded", false, "stdout", out, "stderr", ""))
			.toList();
		String result = json.writeValueAsString(Map.of("bootId", "b", "compile",
				Map.of("ok", compiled, "timeMs", 900, "timedOut", false, "output", compileOutput), "tests", compiled ? tests : List.of()));
		jdbc.update("update code_job set status = 'DONE', result = ?::jsonb, runner_id = 'test-runner', finished_at = now() where id = ?",
				result, id);
	}

	JsonNode poll(AppUser user, UUID id) throws Exception {
		return json.readTree(mvc.perform(get("/api/code/runs/" + id).with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andReturn()
			.getResponse()
			.getContentAsString());
	}

	@Test
	void guests_get_nothing() throws Exception {
		mvc.perform(get("/api/code/exercises/" + SLUG)).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/code/exercises")).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/code/runs").with(xsrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isUnauthorized());
	}

	void useUpCodeTrial(AppUser user) {
		jdbc.update("""
				insert into pro_trial_use (user_id, day, kind, item)
				select ?, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'CODE', 'other-' || n from generate_series(1, 3) n
				""", user.id());
	}

	@Test
	void members_without_pro_run_a_pro_exercise_on_the_trial_and_rerunning_it_is_free() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(member)))
			.andExpect(jsonPath("$.access").value("pro"))
			.andExpect(jsonPath("$.canRun").value(true))
			.andExpect(jsonPath("$.trial.remaining").value(3))
			.andExpect(jsonPath("$.trial.unlocked").value(false));
		UUID id = queued(member, "RUN");
		finish(id, List.of("x"), true, "");
		assertThat(poll(member, id).get("status").asString()).isEqualTo("DONE");
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(member)))
			.andExpect(jsonPath("$.trial.used").value(1))
			.andExpect(jsonPath("$.trial.unlocked").value(true));
		queued(member, "SUBMIT");
		assertThat(jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ? and kind = 'CODE'",
				Integer.class, member.id())).isEqualTo(1);
	}

	@Test
	void members_without_pro_read_the_exercise_but_cannot_run_it_once_the_trial_is_used_up() throws Exception {
		AppUser member = existingUser();
		useUpCodeTrial(member);
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(member))).andExpect(status().isOk());
		submit(member, "RUN", exercise().starter()).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(member)))
			.andExpect(jsonPath("$.access").value("pro"))
			.andExpect(jsonPath("$.canRun").value(false))
			.andExpect(jsonPath("$.trial.remaining").value(0));
		mvc.perform(get("/api/code/runs/" + UUID.randomUUID()).with(signedInAs(member))).andExpect(status().isNotFound());
	}

	@Test
	void pro_members_have_no_trial_on_exercises() throws Exception {
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(proUser())))
			.andExpect(jsonPath("$.canRun").value(true))
			.andExpect(jsonPath("$.trial").doesNotExist());
	}

	@Test
	void a_pro_run_cannot_be_polled_once_pro_is_gone() throws Exception {
		AppUser user = proUser();
		UUID id = queued(user, "RUN");
		jdbc.update("update entitlement set revoked_at = now() where user_id = ?", user.id());
		mvc.perform(get("/api/code/runs/" + id).with(signedInAs(user)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
	}

	/** The hardest exercises: Pro only, never a trial use. */
	static final String PRO_ONLY = "sua-ai-deadlock-chuyen-tien";

	@Test
	void pro_only_exercises_never_take_a_trial_and_run_for_pro_members() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/code/exercises/" + PRO_ONLY).with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.access").value("pro_only"))
			.andExpect(jsonPath("$.canRun").value(false))
			.andExpect(jsonPath("$.trial").doesNotExist());
		submit(member, PRO_ONLY, "RUN", "class Main {}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		mvc.perform(get("/api/code/runs/" + UUID.randomUUID()).with(signedInAs(member))).andExpect(status().isNotFound());
		assertThat(jdbc.queryForObject("select count(*) from pro_trial_use where user_id = ?", Integer.class,
				member.id())).isZero();
		AppUser pro = proUser();
		mvc.perform(get("/api/code/exercises/" + PRO_ONLY).with(signedInAs(pro))).andExpect(jsonPath("$.canRun").value(true));
		UUID id = queued(pro, PRO_ONLY, "RUN");
		jdbc.update("update entitlement set revoked_at = now() where user_id = ?", pro.id());
		mvc.perform(get("/api/code/runs/" + id).with(signedInAs(pro))).andExpect(status().isForbidden());
	}

	@Test
	void givenAProOnlyExercise_whenAFreeMemberReadsIt_thenNoStatementStarterExampleClaimOrHint() throws Exception {
		Exercise exercise = catalog.find(PRO_ONLY).orElseThrow();
		String body = mvc.perform(get("/api/code/exercises/" + PRO_ONLY).with(signedInAs(existingUser())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title").value(exercise.title("vi")))
			.andExpect(jsonPath("$.statement").value(""))
			.andExpect(jsonPath("$.starter").value(""))
			.andExpect(jsonPath("$.examples").isEmpty())
			.andExpect(jsonPath("$.hints").isEmpty())
			.andExpect(jsonPath("$.aiClaim").doesNotExist())
			.andReturn()
			.getResponse()
			.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
		exercise.meta().hints().forEach(hint -> assertThat(body).doesNotContain(hint.text("vi")));

		mvc.perform(get("/api/code/exercises/" + PRO_ONLY).with(signedInAs(proUser())))
			.andExpect(jsonPath("$.statement").value(exercise.statement("vi")))
			.andExpect(jsonPath("$.starter").value(exercise.starter()))
			.andExpect(jsonPath("$.hints.length()").value(exercise.meta().hints().size()));
	}

	@Test
	void free_exercises_run_for_any_member() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/code/exercises/" + FREE).with(signedInAs(member)))
			.andExpect(jsonPath("$.access").value("free"))
			.andExpect(jsonPath("$.canRun").value(true))
			.andExpect(jsonPath("$.kind").value("fix-ai"))
			.andExpect(jsonPath("$.aiClaim").isNotEmpty())
			.andExpect(jsonPath("$.hints.length()").value(catalog.find(FREE).orElseThrow().meta().hints().size()));
		UUID id = queued(member, FREE, "RUN");
		finish(id, List.of("x", "y"), true, "");
		assertThat(poll(member, id).get("status").asString()).isEqualTo("DONE");
	}

	@Test
	void solution_stays_locked_until_three_failed_compiled_submissions() throws Exception {
		AppUser member = existingUser();
		Exercise free = catalog.find(FREE).orElseThrow();
		String view = mvc.perform(get("/api/code/exercises/" + FREE).with(signedInAs(member)))
			.andExpect(jsonPath("$.progress.solutionUnlocked").value(false))
			.andReturn().getResponse().getContentAsString();
		assertThat(view).doesNotContain(free.solution().substring(free.solution().indexOf("// Sửa")).lines().findFirst().orElseThrow());
		solutionLocked(member);

		// A compile error is not a real attempt; nor is a RUN.
		UUID broken = queued(member, FREE, "SUBMIT");
		finish(broken, List.of(), false, "Main.java:1: error: x\n1 error\n");
		poll(member, broken);
		UUID run = queued(member, FREE, "RUN");
		finish(run, List.of("wrong", "wrong"), true, "");
		poll(member, run);
		for (int i = 0; i < 2; i++) {
			UUID wrong = queued(member, FREE, "SUBMIT");
			finish(wrong, free.testsFor(com.vinhnq.api.coderun.domain.RunMode.SUBMIT).stream().map(t -> "wrong").toList(), true, "");
			poll(member, wrong);
			poll(member, wrong); // graded once: polling again does not count twice
		}
		solutionLocked(member);
		mvc.perform(get("/api/code/exercises").with(signedInAs(member)))
			.andExpect(jsonPath("$[?(@.slug == '" + FREE + "')].progress.submits").value(3))
			.andExpect(jsonPath("$[?(@.slug == '" + FREE + "')].progress.failedSubmits").value(2))
			.andExpect(jsonPath("$[?(@.slug == '" + FREE + "')].progress.runs").value(1))
			.andExpect(jsonPath("$[?(@.slug == '" + FREE + "')].progress.attempted").value(true))
			.andExpect(jsonPath("$[?(@.slug == '" + FREE + "')].solved").value(false));

		UUID third = queued(member, FREE, "SUBMIT");
		finish(third, free.testsFor(com.vinhnq.api.coderun.domain.RunMode.SUBMIT).stream().map(t -> "wrong").toList(), true, "");
		poll(member, third);
		mvc.perform(get("/api/code/exercises/" + FREE + "/solution").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.source").value(free.solution()));
		// Someone else's attempts do not unlock it for you.
		solutionLocked(existingUser());
	}

	@Test
	void solving_unlocks_the_solution_and_survives_the_job_purge() throws Exception {
		AppUser user = proUser();
		UUID id = queued(user, "SUBMIT");
		finish(id, exercise().testsFor(com.vinhnq.api.coderun.domain.RunMode.SUBMIT).stream().map(TestCase::expected).toList(), true, "");
		poll(user, id);
		jdbc.update("delete from code_job where user_id = ?", user.id());
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(user)))
			.andExpect(jsonPath("$.solved").value(true))
			.andExpect(jsonPath("$.progress.solutionUnlocked").value(true));
		mvc.perform(get("/api/code/exercises/" + SLUG + "/solution").with(signedInAs(user))).andExpect(status().isOk());
		mvc.perform(get("/api/code/exercises/no-such/solution").with(signedInAs(user))).andExpect(status().isNotFound());
	}

	void solutionLocked(AppUser user) throws Exception {
		mvc.perform(get("/api/code/exercises/" + FREE + "/solution").with(signedInAs(user)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("solution_locked"));
	}

	@Test
	void exercise_view_has_examples_but_no_hidden_test_data() throws Exception {
		AppUser user = existingUser();
		String body = mvc.perform(get("/api/code/exercises/" + SLUG).param("locale", "en").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title").value("Count distinct amounts with a HashSet"))
			.andExpect(jsonPath("$.examples.length()").value(exercise().examples().size()))
			.andExpect(jsonPath("$.hiddenTests").value(exercise().hidden().size()))
			.andExpect(jsonPath("$.starter").value(exercise().starter()))
			.andReturn()
			.getResponse()
			.getContentAsString();
		for (Exercise any : catalog.all()) {
			for (TestCase hidden : any.hidden()) {
				for (String secret : List.of(hidden.input(), hidden.expected())) {
					// Every string contains the empty one: a test with no input has nothing to leak. Another exercise's
					// "1" also turns up in this one's public examples by chance, so only longer data counts there.
					boolean own = any.slug().equals(SLUG);
					if (own ? !secret.isEmpty() : secret.length() >= 6) {
						assertThat(body).doesNotContain(json.writeValueAsString(secret).replaceAll("^\"|\"$", ""));
					}
				}
			}
		}
		mvc.perform(get("/api/code/exercises/no-such-exercise").with(signedInAs(user))).andExpect(status().isNotFound());
		mvc.perform(get("/api/code/exercises").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(catalog.all().size()));
	}

	@Test
	void run_queues_example_inputs_only_and_submit_adds_hidden_inputs_but_never_outputs() throws Exception {
		AppUser user = proUser();
		UUID run = queued(user, "RUN");
		List<String> runInputs = List.of((String[]) jdbc.queryForObject("select inputs from code_job where id = ?",
				(rs, n) -> rs.getArray(1).getArray(), run));
		assertThat(runInputs).containsExactlyElementsOf(exercise().examples().stream().map(TestCase::input).toList());
		finish(run, List.of("", ""), true, "");

		UUID submit = queued(user, "SUBMIT");
		Map<String, Object> row = jdbc.queryForMap("select * from code_job where id = ?", submit);
		assertThat(row.get("result")).isNull();
		String everything = row.values().toString() + List.of((String[]) jdbc.queryForObject(
				"select inputs from code_job where id = ?", (rs, n) -> rs.getArray(1).getArray(), submit));
		assertThat(everything).contains(exercise().hidden().getFirst().input());
		for (TestCase hidden : exercise().hidden()) {
			assertThat(everything).doesNotContain(hidden.expected().strip());
		}
	}

	@Test
	void accepted_submission_is_graded_once_marks_solved_and_hides_hidden_tests() throws Exception {
		AppUser user = proUser();
		UUID id = queued(user, "SUBMIT");
		JsonNode waiting = poll(user, id);
		assertThat(waiting.get("status").asString()).isEqualTo("QUEUED");
		assertThat(waiting.get("queuePosition").asLong()).isZero();

		List<TestCase> all = exercise().testsFor(com.vinhnq.api.coderun.domain.RunMode.SUBMIT);
		finish(id, all.stream().map(t -> t.expected().replace("\n", "  \r\n")).toList(), true, "");
		JsonNode done = poll(user, id);
		assertThat(done.get("status").asString()).isEqualTo("DONE");
		JsonNode result = done.get("result");
		assertThat(result.get("accepted").asBoolean()).isTrue();
		assertThat(result.get("passed").asInt()).isEqualTo(all.size());
		for (JsonNode test : result.get("tests")) {
			assertThat(test.get("verdict").asString()).isEqualTo("PASSED");
			if (test.get("hidden").asBoolean()) {
				assertThat(test.get("input").isNull()).isTrue();
				assertThat(test.get("expected").isNull()).isTrue();
				assertThat(test.get("stdout").isNull()).isTrue();
				assertThat(test.get("stderr").isNull()).isTrue();
			}
			else {
				assertThat(test.get("expected").asString()).isNotBlank();
			}
		}
		assertThat(jdbc.queryForObject("select count(*) from code_solved where user_id = ? and exercise = ?",
				Integer.class, user.id(), SLUG)).isEqualTo(1);
		mvc.perform(get("/api/code/exercises/" + SLUG).with(signedInAs(user))).andExpect(jsonPath("$.solved").value(true));
		// Grading is stored: a second read returns the same verdicts.
		assertThat(poll(user, id).get("result")).isEqualTo(result);
	}

	@Test
	void a_failed_hidden_test_says_what_it_tries_and_the_others_do_not() throws Exception {
		AppUser user = proUser();
		UUID id = queued(user, "SUBMIT");
		int examples = exercise().examples().size();
		List<TestCase> all = exercise().testsFor(com.vinhnq.api.coderun.domain.RunMode.SUBMIT);
		// The first example and the first hidden test are wrong, the rest pass.
		finish(id, java.util.stream.IntStream.range(0, all.size())
			.mapToObj(i -> i == 0 || i == examples ? "nope" : all.get(i).expected())
			.toList(), true, "");
		JsonNode notes = poll(user, id).get("notes");
		assertThat(notes.propertyNames()).containsExactly(String.valueOf(examples));
		assertThat(notes.at("/" + examples + "/vi").asString()).isEqualTo(all.get(examples).note().get("vi"));
		assertThat(notes.at("/" + examples + "/en").asString()).isEqualTo(all.get(examples).note().get("en"));
		// Stored with the run: verdicts only, so a corrected note also shows on older runs.
		assertThat(jdbc.queryForObject("select graded::text from code_job where id = ?", String.class, id))
			.doesNotContain(all.get(examples).note().get("en"));
	}

	@Test
	void wrong_answer_and_compile_errors_are_reported() throws Exception {
		AppUser user = proUser();
		UUID wrong = queued(user, "RUN");
		finish(wrong, List.of("0\n", exercise().examples().get(1).expected()), true, "");
		JsonNode graded = poll(user, wrong).get("result");
		assertThat(graded.get("accepted").asBoolean()).isFalse();
		assertThat(graded.at("/tests/0/verdict").asString()).isEqualTo("WRONG_ANSWER");
		assertThat(graded.at("/tests/0/stdout").asString()).isEqualTo("0\n");
		assertThat(graded.at("/tests/1/verdict").asString()).isEqualTo("PASSED");

		UUID broken = queued(user, "RUN");
		finish(broken, List.of(), false, "/work/src/Main.java:3: error: incompatible types: String cannot be converted to int\n    int x = \"a\";\n1 error\n");
		JsonNode compile = poll(user, broken).get("result");
		assertThat(compile.get("compiled").asBoolean()).isFalse();
		assertThat(compile.at("/diagnostics/0/line").asInt()).isEqualTo(3);
		assertThat(compile.at("/diagnostics/0/message").asString()).startsWith("incompatible types");
		assertThat(compile.get("compileOutput").asString()).startsWith("Main.java:3: error").doesNotContain("/work/src");
		assertThat(compile.at("/tests/0/verdict").asString()).isEqualTo("NOT_RUN");
	}

	@Test
	void runs_of_someone_else_are_not_found() throws Exception {
		AppUser owner = proUser();
		UUID id = queued(owner, "RUN");
		mvc.perform(get("/api/code/runs/" + id).with(signedInAs(proUser()))).andExpect(status().isNotFound());
	}

	@Test
	void one_run_at_a_time_then_per_minute_and_per_day_limits_with_retry_after() throws Exception {
		AppUser user = proUser();
		queued(user, "RUN");
		submit(user, "RUN", "class Main {}").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.reason").value("busy"))
			.andExpect(header().exists("Retry-After"));
		jdbc.update("update code_job set status = 'DONE' where user_id = ?", user.id());

		insertFinished(user, 9, "now() - interval '30 seconds'");
		submit(user, "RUN", "class Main {}").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.reason").value("per_minute"))
			.andExpect(header().string("Retry-After", org.hamcrest.Matchers.matchesRegex("[1-9][0-9]?")));

		AppUser heavy = proUser();
		insertFinished(heavy, 200, "now() - interval '2 hours'");
		submit(heavy, "RUN", "class Main {}").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.reason").value("per_day"));
	}

	@Test
	void a_full_global_queue_gets_429_and_no_runner_gets_503() throws Exception {
		for (int i = 0; i < 20; i++) {
			queued(proUser(), "RUN");
		}
		submit(proUser(), "RUN", "class Main {}").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.reason").value("queue_full"))
			.andExpect(header().exists("Retry-After"));
		cleanUp();

		jdbc.update("update code_runner set seen_at = now() - interval '5 minutes'");
		submit(proUser(), "RUN", "class Main {}").andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("runner_unavailable"))
			.andExpect(header().string("Retry-After", "30"));
	}

	@Test
	void oversized_or_empty_source_and_unknown_exercise_are_rejected() throws Exception {
		AppUser user = proUser();
		submit(user, "RUN", " ").andExpect(status().isBadRequest());
		submit(user, "RUN", "x".repeat(33 * 1024)).andExpect(status().isBadRequest());
		mvc.perform(post("/api/code/runs").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"exercise\":\"nope\",\"mode\":\"RUN\",\"source\":\"class Main {}\"}")).andExpect(status().isNotFound());
	}

	@Test
	void housekeeping_fails_jobs_whose_runner_vanished() throws Exception {
		AppUser user = proUser();
		UUID id = queued(user, "RUN");
		jdbc.update("update code_job set status = 'RUNNING', runner_id = 'gone', lease_until = now() - interval '1 second' where id = ?", id);
		runs.housekeeping();
		JsonNode failed = poll(user, id);
		assertThat(failed.get("status").asString()).isEqualTo("FAILED");
		assertThat(failed.get("error").asString()).isEqualTo("sandbox_failed");
	}

	void insertFinished(AppUser user, int count, String createdAt) {
		for (int i = 0; i < count; i++) {
			jdbc.update("insert into code_job (id, user_id, exercise, mode, status, source, inputs, time_ms, memory_mb, output_bytes, created_at)"
					+ " values (?, ?, ?, 'RUN', 'DONE', 'x', '{}', 1000, 64, 1024, " + createdAt + ")", UUID.randomUUID(), user.id(), SLUG);
		}
	}

}
