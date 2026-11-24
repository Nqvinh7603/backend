package com.vinhnq.api.newsletter.web;

import com.vinhnq.api.newsletter.application.NewsletterService;
import com.vinhnq.api.shared.config.AppProperties;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public, token-authenticated (no session, no CSRF: the HMAC token is the credential). Mail apps POST
 * {@code List-Unsubscribe=One-Click} (RFC 8058) to the same URL the web page uses.
 */
@RestController
@RequestMapping("/api/newsletter")
class NewsletterController {

	private final NewsletterService newsletter;

	private final AppProperties app;

	NewsletterController(NewsletterService newsletter, AppProperties app) {
		this.newsletter = newsletter;
		this.app = app;
	}

	@PostMapping("/unsubscribe")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void unsubscribe(@RequestParam(required = false) String token) {
		newsletter.unsubscribe(token);
	}

	@PostMapping("/resubscribe")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void resubscribe(@RequestParam(required = false) String token) {
		newsletter.resubscribe(token);
	}

	/** A client that opens the List-Unsubscribe URL with GET gets the confirmation page instead (GET changes nothing). */
	@GetMapping("/unsubscribe")
	ResponseEntity<Void> unsubscribePage(@RequestParam(required = false) String token) {
		String query = token == null ? "" : "?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
		return ResponseEntity.status(HttpStatus.FOUND)
			.location(URI.create(app.baseUrl() + "/unsubscribe/" + query))
			.build();
	}

}
