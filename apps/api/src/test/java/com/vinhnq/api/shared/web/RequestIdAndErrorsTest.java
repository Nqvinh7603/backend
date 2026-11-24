package com.vinhnq.api.shared.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Request ids on every response, and one error format (RFC 9457) for every layer. */
class RequestIdAndErrorsTest extends IntegrationTestSupport {

	@Test
	void givenProxyRequestId_whenAnyRequest_thenEchoedEvenOn401() throws Exception {
		mvc.perform(get("/api/me").header("X-Request-Id", "cf-ray-8a1b2c3d"))
			.andExpect(status().isUnauthorized())
			.andExpect(header().string("X-Request-Id", "cf-ray-8a1b2c3d"));
	}

	@Test
	void givenNoOrUnsafeRequestId_whenAnyRequest_thenFreshUuidGenerated() throws Exception {
		String generated = mvc.perform(get("/api/actuator/health"))
			.andReturn()
			.getResponse()
			.getHeader("X-Request-Id");
		String replaced = mvc.perform(get("/api/actuator/health").header("X-Request-Id", "bad id\r\nX-Evil: 1"))
			.andReturn()
			.getResponse()
			.getHeader("X-Request-Id");

		assertThat(generated).matches("[0-9a-f-]{36}");
		assertThat(replaced).matches("[0-9a-f-]{36}");
	}

	@Test
	void givenAnonymous_whenProtectedEndpoint_then401ProblemDetailWithErrorCode() throws Exception {
		problem(mvc.perform(get("/api/me")), 401).andExpect(jsonPath("$.title").value("Unauthorized"))
			.andExpect(jsonPath("$.error").value("unauthenticated"))
			.andExpect(jsonPath("$.instance").value("/api/me"));
	}

	@Test
	void givenMissingCsrfToken_whenUnsafeRequest_then403ProblemDetail() throws Exception {
		problem(mvc.perform(post("/api/contributions").with(signedInAs(existingUser()))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")), 403).andExpect(jsonPath("$.error").value("forbidden"));
	}

	@Test
	void givenMissingPermission_whenAdminEndpoint_then403ProblemDetailFromMethodSecurity() throws Exception {
		problem(mvc.perform(get("/api/admin/users").with(signedInAs(existingUser()))), 403)
			.andExpect(jsonPath("$.error").value("forbidden"));
	}

	@Test
	void givenOversizedBody_whenPostingAnywhere_then413ProblemDetail() throws Exception {
		problem(mvc.perform(post("/api/contributions").with(signedInAs(existingUser()))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"title\":\"" + "x".repeat(70 * 1024) + "\"}")), 413)
			.andExpect(jsonPath("$.error").value("payload_too_large"));
	}

	@Test
	void givenValidationErrorOrUnknownPath_whenRequesting_thenProblemDetail() throws Exception {
		problem(mvc.perform(post("/api/auth/login").with(xsrf())
			.header("CF-Connecting-IP", "test-" + java.util.UUID.randomUUID())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"\"}")), 400);
		problem(mvc.perform(get("/api/nope").with(signedInAs(existingUser()))), 404);
	}

	@Test
	void givenWrongPassword_whenLoggingIn_then401ProblemDetailWithCode() throws Exception {
		problem(mvc.perform(post("/api/auth/login").with(xsrf())
			.header("CF-Connecting-IP", "test-" + java.util.UUID.randomUUID())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"nobody@example.com\",\"password\":\"whatever it is\"}")), 401)
			.andExpect(jsonPath("$.error").value("invalid_credentials"));
	}

	private static ResultActions problem(ResultActions result, int status) throws Exception {
		return result.andExpect(status().is(status))
			.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
			.andExpect(jsonPath("$.status").value(status))
			.andExpect(header().exists("X-Request-Id"));
	}

}
