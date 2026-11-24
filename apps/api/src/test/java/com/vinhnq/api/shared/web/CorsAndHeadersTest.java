package com.vinhnq.api.shared.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import org.junit.jupiter.api.Test;

class CorsAndHeadersTest extends IntegrationTestSupport {

	@Test
	void givenAppOrigin_whenPreflight_thenAllowedWithCredentials() throws Exception {
		mvc.perform(options("/api/progress").header("Origin", "http://localhost:3000")
			.header("Access-Control-Request-Method", "PUT")
			.header("Access-Control-Request-Headers", "X-XSRF-TOKEN, Content-Type"))
			.andExpect(status().isOk())
			.andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:3000"))
			.andExpect(header().string("Access-Control-Allow-Credentials", "true"));
	}

	@Test
	void givenForeignOrigin_whenPreflight_thenRejected() throws Exception {
		mvc.perform(options("/api/progress").header("Origin", "https://evil.example")
			.header("Access-Control-Request-Method", "PUT"))
			.andExpect(status().isForbidden())
			.andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
	}

	@Test
	void givenAnyApiResponse_whenReturned_thenSecurityHeadersSet() throws Exception {
		mvc.perform(get("/api/me").with(signedInAs(existingUser())))
			.andExpect(header().string("X-Content-Type-Options", "nosniff"))
			.andExpect(header().string("X-Frame-Options", "DENY"))
			.andExpect(header().string("Referrer-Policy", "no-referrer"))
			.andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
			.andExpect(header().string("Permissions-Policy", "camera=(), microphone=(), geolocation=()"));
	}

}
