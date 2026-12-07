package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.PaymentConfirmation;
import com.vinhnq.api.pro.application.ProProperties;
import com.vinhnq.api.pro.domain.ProException;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Stub for automatic reconciliation (bank feed such as SePay / Casso): off (404) unless PAYMENT_WEBHOOK_ENABLED.
 * The raw body must be signed: {@code X-Signature: hex(HMAC-SHA256(PAYMENT_WEBHOOK_SECRET, body))}. Body
 * {@code {"memo": "...", "amountVnd": 79000, "providerRef": "..."}}; a provider with its own format needs a small
 * adapter that maps its fields here. See apps/api/README.md.
 */
@RestController
@Tag(name = "Payments", description = "Bank-feed webhook (disabled by default)")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class PaymentWebhookController {

	static final String PATH = "/api/payments/webhook";

	private final ProProperties properties;

	private final PaymentConfirmation confirmation;

	private final JsonMapper json;

	record Ack(String result) {
	}

	@PostMapping(PATH)
	ResponseEntity<Ack> webhook(HttpServletRequest request,
			@RequestHeader(name = "X-Signature", required = false) String signature) throws IOException {
		String secret = properties.webhookSecret();
		if (!properties.webhookEnabled() || secret == null || secret.isBlank()) {
			throw new ProException(404, "not_found", "Not found");
		}
		// Body read only once the endpoint is known to be on (size already capped by RequestSizeLimitFilter).
		byte[] body = request.getInputStream().readAllBytes();
		if (signature == null || !MessageDigest.isEqual(hmac(secret, body).getBytes(StandardCharsets.US_ASCII),
				signature.strip().toLowerCase().getBytes(StandardCharsets.US_ASCII))) {
			throw new ProException(401, "bad_signature", "Invalid signature");
		}
		JsonNode node;
		try {
			node = json.readTree(body);
		}
		catch (RuntimeException ex) {
			throw new ProException(400, "invalid_input", "Body must be JSON");
		}
		String memo = node.path("memo").asString("");
		long amount = node.path("amountVnd").asLong(0);
		String ref = node.path("providerRef").asString("");
		if (memo.isBlank() || amount <= 0 || ref.isBlank() || ref.length() > 200) {
			throw new ProException(400, "invalid_input", "memo, amountVnd and providerRef are required");
		}
		return ResponseEntity.ok(new Ack(confirmation.confirmTransfer(memo, amount, ref).name()));
	}

	static String hmac(String secret, byte[] body) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(body));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

}
