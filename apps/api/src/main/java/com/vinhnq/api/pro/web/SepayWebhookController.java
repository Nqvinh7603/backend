package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.PaymentConfirmation;
import com.vinhnq.api.pro.application.ProProperties;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.shared.security.ClientIp;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * SePay bank-feed webhook: SePay watches the owner's account and POSTs every balance change here with
 * {@code Authorization: Apikey <SEPAY_API_KEY>}. Incoming transfers go through the same matching as the generic
 * webhook (order code in the memo + exact amount); the SePay transaction id is the dedupe key. Off (404) while
 * SEPAY_API_KEY is blank. SePay retries on non-2xx, so anything we deliberately ignore (outgoing money, no match)
 * still answers 200 {@code success: true}; unmatched transfers stay for the admin, as with manual checks. With
 * SEPAY_ALLOWED_IPS set, other client IPs get 403.
 */
@Slf4j
@RestController
@Tag(name = "Payments", description = "SePay bank-feed webhook (disabled without SEPAY_API_KEY)")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class SepayWebhookController {

	static final String PATH = "/api/payments/sepay";

	private static final String SCHEME = "apikey ";

	private final ProProperties properties;

	private final PaymentConfirmation confirmation;

	private final JsonMapper json;

	record Ack(boolean success, String result) {
	}

	@PostMapping(PATH)
	ResponseEntity<Ack> webhook(HttpServletRequest request,
			@RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) throws IOException {
		String key = properties.sepayApiKey();
		if (key == null) {
			throw new ProException(404, "not_found", "Not found");
		}
		// Optional allowlist (SEPAY_ALLOWED_IPS): the real client IP from Cloudflare, checked before the key and the body.
		String ip = ClientIp.of(request);
		if (!properties.sepayAllowedIps().isEmpty() && !properties.sepayAllowedIps().contains(ip)) {
			log.warn("SePay webhook refused: IP {} not in SEPAY_ALLOWED_IPS", ip);
			throw new ProException(403, "forbidden", "Forbidden");
		}
		if (!matches(key, authorization)) {
			throw new ProException(401, "bad_signature", "Invalid API key");
		}
		// Parsed only after the key matched: an unauthenticated caller never gets the JSON parser to work for it.
		JsonNode body;
		try {
			body = json.readTree(request.getInputStream().readAllBytes());
		}
		catch (RuntimeException ex) {
			throw new ProException(400, "invalid_input", "Body must be JSON");
		}
		long id = body.path("id").asLong(0);
		long amount = body.path("transferAmount").asLong(0);
		// SePay's "Gửi thử" button posts a sample without a real transaction id: acknowledge it, change nothing.
		if (id <= 0 || !"in".equals(body.path("transferType").asString("")) || amount <= 0) {
			log.info("SePay webhook ignored (id {}, type '{}', amount {}), fields {}", id,
					body.path("transferType").asString(""), amount, body.propertyNames());
			return ResponseEntity.ok(new Ack(true, "IGNORED"));
		}
		// SePay may cut our code out into `code` (when a payment-code prefix is set) and leave the rest in `content`.
		String memo = body.path("code").asString("") + " " + body.path("content").asString("");
		PaymentConfirmation.Result result = confirmation.confirmTransfer(memo, amount, "sepay:" + id);
		log.info("SePay transfer {} ({} VND): {}", id, amount, result);
		return ResponseEntity.ok(new Ack(true, result.name()));
	}

	private static boolean matches(String key, String authorization) {
		if (authorization == null || authorization.length() <= SCHEME.length()
				|| !authorization.regionMatches(true, 0, SCHEME, 0, SCHEME.length())) {
			return false;
		}
		byte[] given = authorization.substring(SCHEME.length()).strip().getBytes(StandardCharsets.UTF_8);
		return MessageDigest.isEqual(key.getBytes(StandardCharsets.UTF_8), given);
	}

}
