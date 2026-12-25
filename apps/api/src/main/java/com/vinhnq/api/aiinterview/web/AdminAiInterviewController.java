package com.vinhnq.api.aiinterview.web;

import com.vinhnq.api.aiinterview.application.AiAdminService;
import com.vinhnq.api.aiinterview.domain.AiAdminView;
import com.vinhnq.api.aiinterview.domain.AiSpend;
import com.vinhnq.api.shared.domain.InvalidInputException;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.Set;
import org.springframework.web.bind.annotation.PathVariable;
import com.vinhnq.api.aiinterview.domain.OttoSample;
import org.springframework.web.bind.annotation.RequestParam;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** AI spend this month vs the cap (analytics.read) and the kill switch (features.manage). */
@RestController
@RequestMapping("/api/admin/ai-interview")
@Tag(name = "AI interview", description = "Mock interview graded by Claude against SteelReed's reference answers")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminAiInterviewController {

	private final AiAdminService admin;

	private final CurrentUser currentUser;

	@GetMapping("/spend")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<SpendBody> spend(@AuthenticationPrincipal SessionUser principal) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(SpendBody.of(admin.spend(currentUser.actor(principal))));
	}

	@PutMapping("/paused")
	@PreAuthorize("hasAuthority('PERM_features.manage')")
	ResponseEntity<SpendBody> pause(@AuthenticationPrincipal SessionUser principal, @RequestBody PauseBody body) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(SpendBody.of(admin.pause(currentUser.actor(principal), body != null && body.paused())));
	}

	/** Recent "Hỏi Otto" exchanges (kept 30 days), newest first, with no account detail. */
	@GetMapping("/otto-samples")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<List<OttoSample>> ottoSamples(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "0") long before, @RequestParam(defaultValue = "30") int limit) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(admin.ottoSamples(currentUser.actor(principal), before, limit));
	}

	/** Mails the rule against swearing to the author of this message, once; audited. 400 when it does not swear. */
	@PostMapping("/otto-samples/{id}/remind")
	@PreAuthorize("hasAuthority('PERM_users.manage')")
	ResponseEntity<Void> remindOttoAuthor(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		admin.remindOttoAuthor(currentUser.actor(principal), id);
		return ResponseEntity.noContent().build();
	}

	/**
	 * AI interview sessions newest first with the member who ran them; {@code page} (0-based) and {@code size}.
	 * Filters: {@code from} / {@code to} (start day, Vietnam), {@code tier} (FREE, PRO, MAX), {@code status}
	 * (IN_PROGRESS, FINISHED, DELETED), {@code q} (email or name contains).
	 */
	@GetMapping("/sessions")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<AiAdminView.SessionPage> sessions(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String from, @RequestParam(required = false) String to,
			@RequestParam(required = false) String tier, @RequestParam(required = false) String status,
			@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		AiAdminView.Filter filter = filter(from, to, tier, q, status);
		return noStore(admin.sessions(currentUser.actor(principal), filter, Math.multiplyExact(page, size), size));
	}

	/** One session in full (answers, grading, per-call tokens and cost); audited. Deleted ones carry no content. */
	@GetMapping("/sessions/{id}")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<AiAdminView.SessionDetail> session(@AuthenticationPrincipal SessionUser principal,
			@PathVariable long id) {
		return noStore(admin.session(currentUser.actor(principal), id));
	}

	/**
	 * Per-member usage: answers and Otto questions today / 7 / 30 days, cost in [from, to] (default the last 30 days),
	 * last used. {@code sort}: cost (default) or recent. Otto message text is never part of this.
	 */
	@GetMapping("/members")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<AiAdminView.MemberPage> members(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String from, @RequestParam(required = false) String to,
			@RequestParam(required = false) String tier, @RequestParam(required = false) String q,
			@RequestParam(defaultValue = "cost") String sort, @RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		AiAdminView.MemberSort order = switch (sort) {
			case "cost" -> AiAdminView.MemberSort.COST;
			case "recent" -> AiAdminView.MemberSort.RECENT;
			default -> throw new InvalidInputException("sort is cost or recent");
		};
		return noStore(admin.members(currentUser.actor(principal), filter(from, to, tier, q, null), order,
				Math.multiplyExact(page, size), size));
	}

	private static AiAdminView.Filter filter(String from, String to, String tier, String q, String status) {
		LocalDate fromDay = day(from, "from");
		LocalDate toDay = day(to, "to");
		if (fromDay != null && toDay != null && fromDay.isAfter(toDay)) {
			throw new InvalidInputException("from is after to");
		}
		String tierValue = tier == null || tier.isBlank() ? null : tier.trim().toUpperCase(Locale.ROOT);
		if (tierValue != null && !TIERS.contains(tierValue)) {
			throw new InvalidInputException("tier is FREE, PRO or MAX");
		}
		AiAdminView.Status statusValue;
		try {
			statusValue = status == null || status.isBlank() ? null
					: AiAdminView.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException ex) {
			throw new InvalidInputException("status is IN_PROGRESS, FINISHED or DELETED");
		}
		String query = q == null || q.isBlank() ? null : q.trim().substring(0, Math.min(100, q.trim().length()));
		return new AiAdminView.Filter(fromDay, toDay, tierValue, query, statusValue);
	}

	private static LocalDate day(String value, String name) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(value.trim());
		}
		catch (DateTimeParseException ex) {
			throw new InvalidInputException(name + " is YYYY-MM-DD");
		}
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	private static final Set<String> TIERS = Set.of("FREE", "PRO", "MAX");

	record PauseBody(boolean paused) {
	}

	record TopUserBody(long userId, String email, String name, int calls, BigDecimal costUsd) {
	}

	record SpendBody(LocalDate month, BigDecimal costUsd, BigDecimal capUsd, BigDecimal todayUsd,
			BigDecimal dailyCapUsd, int calls, BigDecimal averageUsd,
			int refusals, boolean paused, boolean configured, String model, List<TopUserBody> topUsers,
			AiSpend.Chat chat) {

		static SpendBody of(AiSpend s) {
			return new SpendBody(s.month(), s.costUsd(), s.capUsd(), s.todayUsd(), s.dailyCapUsd(), s.calls(), s.averageUsd(), s.refusals(),
					s.paused(), s.configured(), s.model(),
					s.topUsers()
						.stream()
						.map(u -> new TopUserBody(u.userId(), u.email(), u.name(), u.calls(), u.costUsd()))
						.toList(),
					s.chat());
		}

	}

}
