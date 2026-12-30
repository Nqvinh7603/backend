package com.vinhnq.api.trace;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.trace.application.TraceService;
import com.vinhnq.api.user.domain.AppUser;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * "Chạy từng dòng" through the real security chain and Postgres. The runner is simulated by writing its raw result
 * into code_job, like the incident lab tests; the tracer itself is covered by TracerTest and TraceBundleTest.
 */
class TraceApiTest extends IntegrationTestSupport {

	static final String CODE = "public class Main { public static void main(String[] a) { int x = 1; } }";

	static final String TRACE = "{\"trace\":1,\"status\":\"done\",\"file\":\"Main.java\",\"steps\":[{\"l\":1,\"d\":1,\"m\":\"main\",\"v\":[]},{\"l\":0,\"d\":0,\"k\":\"e\"}]}";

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

	JsonNode body(ResultActions actions) throws Exception {
		return json.readTree(actions.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
	}

	ResultActions start(AppUser user, Object body) throws Exception {
		return mvc.perform(post("/api/trace/runs").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

	/** Plays the runner: the job is done and its only test printed {@code stdout}. */
	void finish(String id, String stdout, boolean timedOut) {
		String result = json.writeValueAsString(Map.of("compile", Map.of("ok", true, "timeMs", 900, "timedOut", false, "output", ""),
				"tests", List.of(Map.of("exit", 0, "timeMs", 700, "memoryKb", 60000, "timedOut", timedOut, "outputExceeded",
						false, "stdout", stdout, "stderr", ""))));
		jdbc.update("update code_job set status = 'DONE', result = cast(? as jsonb), finished_at = now() where id = cast(? as uuid)",
				result, id);
	}

	@Test
	void aMemberQueuesATraceAndReadsTheSteps() throws Exception {
		AppUser member = existingUser();
		JsonNode queued = body(start(member, Map.of("source", CODE, "stdin", "7\n")).andExpect(status().isAccepted()));
		String id = queued.get("id").asString();
		assertThat(queued.get("status").asString()).isEqualTo("QUEUED");
		assertThat(queued.get("quota").get("limit").asInt()).isEqualTo(TraceService.FREE_PER_DAY);
		assertThat(queued.get("quota").get("remaining").asInt()).isEqualTo(TraceService.FREE_PER_DAY - 1);

		// The job carries the tracer as Main.java and the learner's code, length-prefixed, followed by stdin.
		Map<String, Object> job = jdbc.queryForMap(
				"select exercise, source, inputs[1] as input, time_ms, memory_mb, output_bytes, kind from code_job where id = cast(? as uuid)", id);
		assertThat(job.get("exercise")).isEqualTo("trace:code");
		assertThat(job.get("kind")).isEqualTo("JAVA");
		assertThat((String) job.get("source")).contains("public class Main", "com.vinhnq.tracer.Tracer");
		assertThat(job.get("input")).isEqualTo(CODE.length() + "\n" + CODE + "7\n");
		assertThat(job.get("output_bytes")).isEqualTo(256 * 1024);

		finish(id, TRACE, false);
		JsonNode done = body(mvc.perform(get("/api/trace/runs/" + id).with(signedInAs(member))).andExpect(status().isOk()));
		assertThat(done.get("status").asString()).isEqualTo("DONE");
		assertThat(done.get("trace").get("status").asString()).isEqualTo("done");
		assertThat(done.get("trace").get("steps").size()).isEqualTo(2);
	}

	@Test
	void outputThatIsNotATraceIsReportedNotPassedOn() throws Exception {
		AppUser member = existingUser();
		String id = body(start(member, Map.of("source", CODE)).andExpect(status().isAccepted())).get("id").asString();
		finish(id, "<script>alert(1)</script>", false);
		JsonNode broken = body(mvc.perform(get("/api/trace/runs/" + id).with(signedInAs(member))).andExpect(status().isOk()));
		assertThat(broken.get("status").asString()).isEqualTo("FAILED");
		assertThat(broken.get("error").asString()).isEqualTo("unreadable");
		assertThat(broken.has("trace")).isFalse();

		jdbc.update("update code_job set status = 'FAILED' where id = cast(? as uuid)", id);
		String killed = body(start(member, Map.of("source", CODE)).andExpect(status().isAccepted())).get("id").asString();
		finish(killed, "", true);
		mvc.perform(get("/api/trace/runs/" + killed).with(signedInAs(member))).andExpect(jsonPath("$.error").value("time"));
	}

	@Test
	void freeMembersGetAFewTracesADayAndProHasNoDailyLimit() throws Exception {
		AppUser member = existingUser();
		for (int i = 0; i < TraceService.FREE_PER_DAY; i++) {
			jdbc.update("""
					insert into code_job (id, user_id, exercise, mode, status, source, inputs, time_ms, memory_mb, output_bytes,
					                      created_at)
					values (gen_random_uuid(), ?, 'trace:code', 'SUBMIT', 'DONE', 'x', '{}', 1000, 64, 1024, now() - interval '2 hours')
					""", member.id());
		}
		mvc.perform(get("/api/trace/quota").with(signedInAs(member)))
			.andExpect(jsonPath("$.limit").value(TraceService.FREE_PER_DAY))
			.andExpect(jsonPath("$.remaining").value(0));
		start(member, Map.of("source", CODE)).andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("pro_required"));

		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", member.id());
		clearCaches();
		mvc.perform(get("/api/trace/quota").with(signedInAs(member))).andExpect(jsonPath("$.limit").value(0));
		start(member, Map.of("source", CODE)).andExpect(status().isAccepted());
	}

	@Test
	void badInputAndStrangersAreTurnedAway() throws Exception {
		AppUser member = existingUser();
		start(member, Map.of("source", "  ")).andExpect(status().isBadRequest());
		start(member, Map.of("source", "x".repeat(TraceService.MAX_SOURCE_BYTES + 1))).andExpect(status().isBadRequest());
		start(member, Map.of("source", CODE, "stdin", "y".repeat(TraceService.MAX_STDIN_BYTES + 1))).andExpect(status().isBadRequest());
		start(member, Map.of("source", "int x = 0;\u0000")).andExpect(status().isBadRequest());
		mvc.perform(post("/api/trace/runs").with(xsrf()).contentType(MediaType.APPLICATION_JSON).content("{\"source\":\"x\"}"))
			.andExpect(status().isUnauthorized());

		String id = body(start(member, Map.of("source", CODE)).andExpect(status().isAccepted())).get("id").asString();
		mvc.perform(get("/api/trace/runs/" + id).with(signedInAs(existingUser()))).andExpect(status().isNotFound());
	}

}
