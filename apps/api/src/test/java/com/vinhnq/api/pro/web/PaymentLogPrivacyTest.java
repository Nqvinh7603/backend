package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;

/** The bank memo is the payer's free text (often their full name): an unmatched transfer must not log it. */
@ExtendWith(OutputCaptureExtension.class)
class PaymentLogPrivacyTest extends ProSupport {

	@Test
	void givenUnmatchedTransfer_whenLogged_thenOnlyTheReferenceAndAmountAreWritten(CapturedOutput output)
			throws Exception {
		String body = "{\"id\":81234567,\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":12345,"
				+ "\"code\":null,\"content\":\"NGUYEN VAN PRIVATEPAYER chuyen tien\",\"referenceCode\":\"FT1\"}";
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk()).andExpect(jsonPath("$.result").value("UNMATCHED"));

		assertThat(output.getAll()).contains("Unmatched transfer sepay:81234567").doesNotContain("PRIVATEPAYER");
	}

}
