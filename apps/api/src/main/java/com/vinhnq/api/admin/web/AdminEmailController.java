package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminEmailService;
import com.vinhnq.api.admin.domain.EmailOverview;
import com.vinhnq.api.admin.domain.MailLog;
import com.vinhnq.api.mail.domain.TestSendLimitException;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The admin Email screen. Reading (quota, automations, audience, log, previews) needs users.read or newsletter.send;
 * switching an automation and sending a test to oneself need newsletter.send. The log shows full recipients to the site owner
 * only (masked for other roles) and bodies are never returned from the log.
 */
@RestController
@Tag(name = "Admin: email", description = "Mail quota, automated mails, audience and send log")
@RequestMapping("/api/admin/email")
@PreAuthorize("hasAnyAuthority('PERM_users.read', 'PERM_newsletter.send')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminEmailController {

	private final AdminEmailService email;

	private final CurrentUser currentUser;

	@GetMapping
	ResponseEntity<EmailOverview> overview() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(email.overview(Instant.now()));
	}

	/**
	 * @param type an automation key or {@code test}; absent = every type
	 * @param status SENT, FAILED or PENDING; absent = any
	 */
	@GetMapping("/log")
	ResponseEntity<MailLog.Page> log(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String type, @RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") @Min(0) int offset,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
			.body(email.log(currentUser.of(principal), type, status, offset, size));
	}

	@GetMapping("/log/{id}")
	ResponseEntity<MailLog.Entry> logEntry(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
			.body(email.logEntry(currentUser.of(principal), id));
	}

	@GetMapping("/automations/{key}/preview")
	PreviewResponse preview(@AuthenticationPrincipal SessionUser principal, @PathVariable String key,
			@RequestParam(required = false) String locale) {
		MailMessage message = email.preview(currentUser.of(principal), key, MailLocale.resolve(locale, null));
		return new PreviewResponse(message.subject(), message.html(), message.text());
	}

	/** Sends the sample to the signed-in admin only; 429 {@code test_send_limit} past 5 an hour. */
	@PostMapping("/automations/{key}/test")
	@PreAuthorize("hasAuthority('PERM_newsletter.send')")
	@ResponseStatus(HttpStatus.ACCEPTED)
	TestResponse test(@AuthenticationPrincipal SessionUser principal, @PathVariable String key,
			@RequestParam(required = false) String locale) {
		MailMessage message = email.sendTest(currentUser.of(principal), key, MailLocale.resolve(locale, null));
		return new TestResponse(message.to(), message.subject());
	}

	/** 409 for mails without a switch (sign-in, account deletion, Pro notices, newsletter). */
	@PutMapping("/automations/{key}")
	@PreAuthorize("hasAuthority('PERM_newsletter.send')")
	ToggleBody toggle(@AuthenticationPrincipal SessionUser principal, @PathVariable String key,
			@Valid @RequestBody ToggleBody body) {
		return new ToggleBody(email.setEnabled(currentUser.of(principal).id(), key, body.enabled()));
	}

	@ExceptionHandler(TestSendLimitException.class)
	ProblemDetail testLimit(TestSendLimitException ex) {
		return Problems.of(HttpStatus.TOO_MANY_REQUESTS, "test_send_limit", ex.getMessage());
	}

	record PreviewResponse(String subject, String html, String text) {
	}

	record TestResponse(String to, String subject) {
	}

	record ToggleBody(@NotNull Boolean enabled) {
	}

}
