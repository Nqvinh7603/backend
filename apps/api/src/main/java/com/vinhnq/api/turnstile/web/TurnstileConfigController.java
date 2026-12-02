package com.vinhnq.api.turnstile.web;

import com.vinhnq.api.shared.security.AuthPaths;
import com.vinhnq.api.turnstile.application.TurnstileVerifier;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.Collections;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The web app asks here whether to render the widget. The site key comes from the API's own config, so the widget
 * shows exactly when the API also verifies (one switch, no rebuild of the web image).
 */
@RestController
@Tag(name = "Auth", description = "Email + password accounts")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class TurnstileConfigController {

	private final TurnstileVerifier verifier;

	@Operation(summary = "Turnstile site key for the password forms; siteKey is null while the bot check is off")
	@GetMapping(AuthPaths.TURNSTILE)
	ResponseEntity<Map<String, String>> config() {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.maxAge(Duration.ofMinutes(1)).cachePrivate())
			.body(Collections.singletonMap("siteKey", verifier.siteKey().orElse(null)));
	}

}
