package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

/** SEPAY_ALLOWED_IPS set: only the listed client IPs (CF-Connecting-IP) reach the SePay webhook. */
@TestPropertySource(properties = "app.pro.sepay-allowed-ips= 203.0.113.7 ,198.51.100.9")
class SepayAllowedIpsTest extends ProSupport {

	private static final String SAMPLE = "{\"gateway\":\"MBBank\"}";

	@Test
	void givenAllowlist_whenCallerIpNotListed_then403EvenWithTheRightKey() throws Exception {
		mvc.perform(post("/api/payments/sepay").header("CF-Connecting-IP", "192.0.2.1")
			.header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content(SAMPLE))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenAllowlist_whenCallerIpListed_thenHandledAsBefore() throws Exception {
		mvc.perform(post("/api/payments/sepay").header("CF-Connecting-IP", "198.51.100.9")
			.header("Authorization", "Apikey test-sepay-key").contentType(MediaType.APPLICATION_JSON).content(SAMPLE))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("IGNORED"));
	}

}
