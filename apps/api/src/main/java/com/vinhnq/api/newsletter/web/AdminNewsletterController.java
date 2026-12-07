package com.vinhnq.api.newsletter.web;

import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.newsletter.application.NewsletterService;
import com.vinhnq.api.newsletter.domain.AnnouncedPost;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.newsletter.domain.PostAnnouncement;
import com.vinhnq.api.newsletter.domain.PostCopy;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Newsletter for new posts. The web app owns the posts: it lists them, asks {@code /summary} which slugs were
 * already announced (its "candidates" are the rest), and sends the chosen post's metadata to preview / send.
 */
@RestController
@RequestMapping("/api/admin/newsletter")
@PreAuthorize("hasAuthority('PERM_newsletter.send')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminNewsletterController {

	private final NewsletterService newsletter;

	private final CurrentUser currentUser;

	@GetMapping("/summary")
	SummaryResponse summary() {
		NewsletterService.Summary s = newsletter.summary();
		return new SummaryResponse(s.subscribers(), s.quota().dailyCap(), s.quota().sentLast24h(),
				s.quota().remaining(), s.announced());
	}

	/** Renders the email for the admin (their own unsubscribe link), in {@code locale} (vi default). */
	@PostMapping("/preview")
	PreviewResponse preview(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody PostRequest body,
			@RequestParam(required = false) String locale) {
		MailMessage message = newsletter.preview(currentUser.of(principal), body.toDomain(),
				MailLocale.resolve(locale, null));
		return new PreviewResponse(message.subject(), message.html(), message.text());
	}

	/** One outbox row per subscriber; 409 {@code already_sent} if this post was announced before. */
	@PostMapping("/send")
	@ResponseStatus(HttpStatus.CREATED)
	CampaignResponse send(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody PostRequest body) {
		return CampaignResponse.from(newsletter.send(currentUser.of(principal), body.toDomain()));
	}

	/** Newest first, offset paging ({@code offset}, {@code size} ≤ 1000) with the total. */
	@GetMapping("/campaigns")
	CampaignPageResponse campaigns(@RequestParam(defaultValue = "0") @Min(0) int offset,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		MailCampaign.Page page = newsletter.history(offset, size);
		return new CampaignPageResponse(page.items().stream().map(CampaignResponse::from).toList(), page.total());
	}

	record CampaignPageResponse(List<CampaignResponse> items, long total) {
	}

	record CopyRequest(@NotBlank @Size(max = 240) String title, @Size(max = 1000) String description,
			@NotBlank @Size(max = 500) String path) {
	}

	/** {@code copies.vi} is required; {@code copies.en} is used for subscribers who read in English. */
	record PostRequest(@NotBlank @Size(max = 200) String slug, @Size(max = 500) String coverPath,
			@Size(max = 500) String coverDarkPath, @NotNull Map<String, @Valid CopyRequest> copies) {

		PostAnnouncement toDomain() {
			Map<String, PostCopy> domain = new HashMap<>();
			copies.forEach((locale, c) -> domain.put(locale,
					c == null ? null : new PostCopy(c.title().strip(), c.description(), c.path())));
			return new PostAnnouncement(slug, blankToNull(coverPath), blankToNull(coverDarkPath), domain);
		}

		private static String blankToNull(String value) {
			return value == null || value.isBlank() ? null : value;
		}

	}

	record SummaryResponse(long subscribers, int dailyCap, long sentLast24h, long remainingToday,
			List<AnnouncedPost> announced) {
	}

	record PreviewResponse(String subject, String html, String text) {
	}

	record CampaignResponse(long id, String slug, String title, String postUrl, Long sentBy, String sentByEmail,
			Instant createdAt, int recipients, long queued, long sent, long failed, Instant finishedAt) {

		static CampaignResponse from(MailCampaign c) {
			return new CampaignResponse(c.id(), c.postSlug(), c.title(), c.postUrl(), c.createdBy(),
					c.createdByEmail(), c.startedAt() == null ? c.createdAt() : c.startedAt(), c.recipients(),
					c.pending(), c.sent(), c.failed(), c.finishedAt());
		}

	}

}
