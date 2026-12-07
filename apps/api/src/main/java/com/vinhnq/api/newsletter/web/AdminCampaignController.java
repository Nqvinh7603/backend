package com.vinhnq.api.newsletter.web;

import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.TestSendLimitException;
import com.vinhnq.api.newsletter.application.CampaignService;
import com.vinhnq.api.newsletter.domain.CampaignAudience;
import com.vinhnq.api.newsletter.domain.CampaignContent;
import com.vinhnq.api.newsletter.domain.CampaignStatus;
import com.vinhnq.api.newsletter.domain.CampaignType;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.pro.application.OfferService;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Locale;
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
 * Email campaigns on the admin Email screen. Reading (list, detail, audience size, preview, the running offer) needs
 * users.read or newsletter.send; creating, editing, scheduling, sending, cancelling and test sends need newsletter.send.
 */
@RestController
@Tag(name = "Admin: email campaigns", description = "Newsletter, offer and announcement campaigns")
@RequestMapping("/api/admin/email/campaigns")
@PreAuthorize("hasAnyAuthority('PERM_users.read', 'PERM_newsletter.send')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminCampaignController {

	private static final String SEND = "hasAuthority('PERM_newsletter.send')";

	private final CampaignService campaigns;

	private final OfferService offers;

	private final CurrentUser currentUser;

	record DraftBody(@NotNull CampaignType type, @Size(max = 200) String name, @NotNull CampaignContent content,
			CampaignAudience audience) {

		CampaignAudience audienceOrDefault() {
			return audience == null ? CampaignAudience.EVERYONE : audience;
		}

	}

	record EditBody(@Size(max = 200) String name, @NotNull CampaignContent content, CampaignAudience audience) {
	}

	/** @param id the saved campaign whose links to tag, or null/0 for an unsaved draft */
	record RenderBody(Long id, @NotNull CampaignType type, @NotNull CampaignContent content) {
	}

	record AudienceBody(@NotNull CampaignType type, CampaignAudience audience) {
	}

	record ScheduleBody(@NotNull Instant at) {
	}

	record DetailResponse(MailCampaign campaign, MailCampaign.Results results) {
	}

	record PreviewResponse(String subject, String html, String text) {
	}

	record TestResponse(String to, String subject) {
	}

	@GetMapping
	ResponseEntity<MailCampaign.Page> list(@RequestParam(required = false) String type,
			@RequestParam(required = false) String status, @RequestParam(defaultValue = "0") @Min(0) int offset,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(campaigns.page(parse(CampaignType.class, type), parse(CampaignStatus.class, status), offset, size));
	}

	@GetMapping("/{id}")
	ResponseEntity<DetailResponse> detail(@PathVariable long id) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new DetailResponse(campaigns.get(id), campaigns.results(id)));
	}

	/** The offer an OFFER campaign would carry now; 204 when nothing runs. */
	@GetMapping("/offer")
	ResponseEntity<LaunchOffer> offer() {
		return offers.advertised()
			.map(offer -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(offer))
			.orElseGet(() -> ResponseEntity.noContent().build());
	}

	@PostMapping("/audience")
	MailCampaign.AudienceCount audience(@Valid @RequestBody AudienceBody body) {
		return campaigns.count(body.type(), body.audience() == null ? CampaignAudience.EVERYONE : body.audience());
	}

	@PostMapping("/preview")
	PreviewResponse preview(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody RenderBody body,
			@RequestParam(required = false) String locale) {
		MailMessage message = campaigns.preview(currentUser.of(principal), body.id() == null ? 0 : body.id(),
				body.type(), body.content(), MailLocale.resolve(locale, null));
		return new PreviewResponse(message.subject(), message.html(), message.text());
	}

	/** Sends the preview to the signed-in admin only; 429 {@code test_send_limit} past 5 an hour. */
	@PostMapping("/test")
	@PreAuthorize(SEND)
	@ResponseStatus(HttpStatus.ACCEPTED)
	TestResponse test(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody RenderBody body,
			@RequestParam(required = false) String locale) {
		MailMessage message = campaigns.sendTest(currentUser.of(principal), body.id() == null ? 0 : body.id(),
				body.type(), body.content(), MailLocale.resolve(locale, null));
		return new TestResponse(message.to(), message.subject());
	}

	@PostMapping
	@PreAuthorize(SEND)
	@ResponseStatus(HttpStatus.CREATED)
	MailCampaign create(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody DraftBody body) {
		return campaigns.create(currentUser.of(principal), body.type(), body.name(), body.content(),
				body.audienceOrDefault());
	}

	@PutMapping("/{id}")
	@PreAuthorize(SEND)
	MailCampaign update(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody EditBody body) {
		return campaigns.update(currentUser.of(principal), id, body.name(), body.content(),
				body.audience() == null ? CampaignAudience.EVERYONE : body.audience());
	}

	@PostMapping("/{id}/schedule")
	@PreAuthorize(SEND)
	MailCampaign schedule(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody ScheduleBody body) {
		return campaigns.schedule(currentUser.of(principal), id, body.at());
	}

	@PostMapping("/{id}/unschedule")
	@PreAuthorize(SEND)
	MailCampaign unschedule(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return campaigns.unschedule(currentUser.of(principal), id);
	}

	@PostMapping("/{id}/send")
	@PreAuthorize(SEND)
	MailCampaign send(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return campaigns.sendNow(currentUser.of(principal), id);
	}

	@PostMapping("/{id}/cancel")
	@PreAuthorize(SEND)
	MailCampaign cancel(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return campaigns.cancel(currentUser.of(principal), id);
	}

	@PostMapping("/{id}/duplicate")
	@PreAuthorize(SEND)
	@ResponseStatus(HttpStatus.CREATED)
	MailCampaign duplicate(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return campaigns.duplicate(currentUser.of(principal), id);
	}

	@ExceptionHandler(TestSendLimitException.class)
	ProblemDetail testLimit(TestSendLimitException ex) {
		return Problems.of(HttpStatus.TOO_MANY_REQUESTS, "test_send_limit", ex.getMessage());
	}

	private static <E extends Enum<E>> E parse(Class<E> type, String value) {
		if (value == null || value.isBlank() || value.equalsIgnoreCase("all")) {
			return null;
		}
		try {
			return Enum.valueOf(type, value.toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException e) {
			throw new InvalidInputException("Unknown " + type.getSimpleName() + ": " + value);
		}
	}

}
