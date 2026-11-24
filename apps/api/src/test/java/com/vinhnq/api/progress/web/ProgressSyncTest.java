package com.vinhnq.api.progress.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class ProgressSyncTest extends IntegrationTestSupport {

	private static final String STORE = """
			{"version":1,"nodes":{"jvm-gc":"done"},"reading":{"jvm-gc":{"percent":80,"at":1732420000000}}}""";

	private static final String OTHER_STORE = """
			{"version":1,"nodes":{"jvm-gc":"doing"},"reading":{}}""";

	private AppUser user;

	@BeforeEach
	void signIn() {
		user = existingUser();
	}

	@Test
	void givenUserWithoutProgress_whenGet_thenVersion0AndNullData() throws Exception {
		mvc.perform(get("/api/progress").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.version").value(0))
			.andExpect(jsonPath("$.data").isEmpty());
	}

	@Test
	void givenNoProgress_whenPutBaseVersion0_thenSavedAsVersion1AndReadBack() throws Exception {
		putProgress(0, STORE).andExpect(status().isOk())
			.andExpect(jsonPath("$.version").value(1))
			.andExpect(jsonPath("$.updatedAt").isNotEmpty());

		mvc.perform(get("/api/progress").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.version").value(1))
			.andExpect(jsonPath("$.data.version").value(1))
			.andExpect(jsonPath("$.data.nodes.jvm-gc").value("done"))
			.andExpect(jsonPath("$.data.reading.jvm-gc.percent").value(80))
			.andExpect(jsonPath("$.updatedAt").isNotEmpty());
	}

	@Test
	void givenVersion1_whenPutBaseVersion1_thenVersion2() throws Exception {
		putProgress(0, STORE).andExpect(status().isOk());

		putProgress(1, OTHER_STORE).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
	}

	@Test
	void givenAnotherDeviceSavedFirst_whenPutStaleBaseVersion_then409WithCurrent() throws Exception {
		putProgress(0, STORE).andExpect(status().isOk());

		putProgress(0, OTHER_STORE).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("conflict"))
			.andExpect(jsonPath("$.current.version").value(1))
			.andExpect(jsonPath("$.current.data.nodes.jvm-gc").value("done"))
			.andExpect(jsonPath("$.current.updatedAt").isNotEmpty());
	}

	@Test
	void givenNoProgress_whenPutFutureBaseVersion_then409WithVersion0() throws Exception {
		putProgress(5, STORE).andExpect(status().isConflict())
			.andExpect(jsonPath("$.current.version").value(0))
			.andExpect(jsonPath("$.current.data").isEmpty());
	}

	@Test
	void givenOneUserSaved_whenAnotherUserGets_thenTheySeeNothing() throws Exception {
		putProgress(0, STORE).andExpect(status().isOk());

		mvc.perform(get("/api/progress").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.version").value(0));
	}

	@Test
	void givenUnsupportedStoreVersion_whenPut_then400() throws Exception {
		putProgress(0, "{\"version\":2,\"nodes\":{}}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.detail").value("data.version must be 1"));
	}

	@Test
	void givenDataNotAnObject_whenPut_then400() throws Exception {
		putProgress(0, "[1,2]").andExpect(status().isBadRequest());
	}

	@Test
	void givenMissingFields_whenPut_then400() throws Exception {
		putRaw("{\"data\":" + STORE + "}").andExpect(status().isBadRequest());
		putRaw("{\"baseVersion\":0}").andExpect(status().isBadRequest());
		putRaw("{\"baseVersion\":-1,\"data\":" + STORE + "}").andExpect(status().isBadRequest());
	}

	@Test
	void givenMalformedJson_whenPut_then400() throws Exception {
		putRaw("{not json").andExpect(status().isBadRequest());
	}

	@Test
	void givenPayloadOver512KB_whenPut_then413() throws Exception {
		String big = "{\"version\":1,\"nodes\":{\"x\":\"" + "a".repeat(600 * 1024) + "\"}}";
		putProgress(0, big).andExpect(status().isPayloadTooLarge());
	}

	@Test
	void givenNoCsrfToken_whenPut_then403() throws Exception {
		mvc.perform(put("/api/progress").with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content(body(0, STORE))).andExpect(status().isForbidden());
	}

	@Test
	void givenXsrfCookieEchoedInHeader_whenPut_thenAccepted() throws Exception {
		Cookie xsrf = mvc.perform(get("/api/progress").with(signedInAs(user)))
			.andReturn()
			.getResponse()
			.getCookie("XSRF-TOKEN");

		mvc.perform(put("/api/progress").with(signedInAs(user))
			.cookie(xsrf)
			.header("X-XSRF-TOKEN", xsrf.getValue())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body(0, STORE))).andExpect(status().isOk());
	}

	private ResultActions putProgress(long baseVersion, String data) throws Exception {
		return putRaw(body(baseVersion, data));
	}

	private ResultActions putRaw(String json) throws Exception {
		return mvc.perform(put("/api/progress").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static String body(long baseVersion, String data) {
		return "{\"baseVersion\":" + baseVersion + ",\"data\":" + data + "}";
	}

}
