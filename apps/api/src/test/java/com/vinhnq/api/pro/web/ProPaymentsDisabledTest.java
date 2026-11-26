package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

/** No VIETQR_BASE_PAYLOAD and the webhook off: checkout closed, webhook invisible. */
@TestPropertySource(properties = { "app.pro.vietqr-base-payload=", "app.pro.webhook-enabled=false" })
class ProPaymentsDisabledTest extends ProSupport {

	@Test
	void givenNoPayload_thenCheckoutClosed_andWebhook404() throws Exception {
		var member = existingUser();
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.paymentsEnabled").value(false))
			.andExpect(jsonPath("$.order").doesNotExist());
		postJson(member, "/api/pro/orders", "{\"plan\":\"PRO_3M\"}").andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error").value("payments_disabled"));
		mvc.perform(post("/api/payments/webhook").header("X-Signature", "x").contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andExpect(status().isNotFound());
	}

}
