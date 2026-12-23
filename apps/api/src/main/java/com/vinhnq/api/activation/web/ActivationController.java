package com.vinhnq.api.activation.web;

import com.vinhnq.api.activation.application.CommunityClickService;
import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.application.GuestFunnelService;
import com.vinhnq.api.activation.application.OnboardingService;
import com.vinhnq.api.activation.application.UpsellService;
import com.vinhnq.api.activation.application.WelcomeService;
import com.vinhnq.api.activation.domain.CommunityClick;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.FunnelReport;
import com.vinhnq.api.activation.domain.Onboarding;
import com.vinhnq.api.activation.domain.StudyGoal;
import com.vinhnq.api.activation.domain.StudyLevel;
import com.vinhnq.api.activation.domain.Welcome;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Activation: the new member's onboarding checklist, funnel events the browser reports (upsell shown, checkout
 * opened), guest upsells reported by the web proxy, the counted Discord redirect and the admin funnel report.
 */
@Slf4j
@RestController
@Tag(name = "Activation", description = "Onboarding checklist and conversion funnel")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ActivationController {

	private final OnboardingService onboarding;

	private final FunnelService funnel;

	private final WelcomeService welcome;

	private final CurrentUser currentUser;

	private final CommunityClickService communityClicks;

	private final UpsellService upsells;

	private final GuestFunnelService guestFunnel;

	record Steps(boolean answer, boolean code, boolean simulation) {
	}

	/**
	 * {@code visible}: show the checklist (first 7 days, not dismissed); {@code completed}: celebrate, then dismiss.
	 * {@code level}: what the member said they study for on the welcome step (null = not answered), for home picks.
	 */
	record OnboardingBody(boolean visible, Steps steps, int done, int total, boolean completed, Instant endsAt,
			String level) {

		static OnboardingBody of(Onboarding o) {
			return of(o, null);
		}

		static OnboardingBody of(Onboarding o, StudyLevel level) {
			return new OnboardingBody(o.visible(), new Steps(o.answer(), o.code(), o.simulation()), o.done(), 3,
					o.completed(), o.endsAt(), level == null ? null : level.key());
		}

	}

	@GetMapping("/api/onboarding")
	ResponseEntity<OnboardingBody> onboarding(@AuthenticationPrincipal SessionUser principal) {
		long userId = currentUser.of(principal).id();
		return noStore(OnboardingBody.of(onboarding.state(userId), welcome.state(userId).level()));
	}

	/**
	 * {@code pending}: a new member who has neither answered nor skipped the level yet. {@code required}: a new member
	 * who has not finished nor skipped the onboarding flow (the web sends them through it first).
	 */
	record WelcomeBody(String level, String goal, boolean pending, boolean required, Instant answeredAt,
			Instant onboardedAt) {

		static WelcomeBody of(Welcome w) {
			return new WelcomeBody(w.level() == null ? null : w.level().key(), w.goal() == null ? null : w.goal().key(),
					w.pending(), w.required(), w.welcomeAt(), w.onboardedAt());
		}

	}

	@GetMapping("/api/welcome")
	ResponseEntity<WelcomeBody> welcome(@AuthenticationPrincipal SessionUser principal) {
		return noStore(WelcomeBody.of(welcome.state(currentUser.of(principal).id())));
	}

	@Operation(summary = "The welcome step was shown (funnel event welcome_shown; skipped while impersonating)")
	@PostMapping("/api/welcome/shown")
	ResponseEntity<WelcomeBody> welcomeShown(@AuthenticationPrincipal SessionUser principal) {
		return noStore(WelcomeBody.of(welcome.shown(currentUser.of(principal).id())));
	}

	/**
	 * {@code level}: junior | middle | senior, or null to skip ("Bỏ qua"); {@code goal}: two_weeks | one_two_months |
	 * learning, or null to keep.
	 */
	record WelcomeAnswer(String level, String goal) {
	}

	@Operation(summary = "Answer (level, goal) or skip (no level) the welcome step; funnel event welcome_level")
	@PostMapping("/api/welcome")
	ResponseEntity<WelcomeBody> answerWelcome(@AuthenticationPrincipal SessionUser principal,
			@RequestBody(required = false) WelcomeAnswer body) {
		StudyLevel level = StudyLevel.parse(body == null ? null : body.level());
		StudyGoal goal = StudyGoal.parse(body == null ? null : body.goal());
		return noStore(WelcomeBody.of(welcome.answer(currentUser.of(principal).id(), level, goal)));
	}

	/** {@code skipped}: the small "Bỏ qua" link instead of the last step's button. */
	record WelcomeDone(Boolean skipped) {
	}

	@Operation(summary = "Finish or skip the mandatory onboarding flow (funnel event onboarding_done, detail done | skipped)")
	@PostMapping("/api/welcome/done")
	ResponseEntity<WelcomeBody> finishWelcome(@AuthenticationPrincipal SessionUser principal,
			@RequestBody(required = false) WelcomeDone body) {
		return noStore(WelcomeBody.of(welcome.finish(currentUser.of(principal).id(), body != null && Boolean.TRUE.equals(body.skipped()))));
	}

	/**
	 * {@code surface}: where the upsell renders (offer_card, banner, review, mock, question, runner…). {@code proactive}:
	 * the member did not open Pro content (offer card, banner, a Pro card inside a deck); false for a lock on Pro content
	 * they opened.
	 */
	record UpsellAsk(String surface, Boolean proactive) {
	}

	record UpsellAnswer(boolean allowed) {
	}

	@Operation(summary = "May this upsell render now? Locks on opened Pro content: always (counts upsell_shown). Proactive upsells: not in the first 3 days unless the member opened Pro content, then one surface per member and Vietnam day (counts upsell_shown when allowed)")
	@PostMapping("/api/upsell")
	ResponseEntity<UpsellAnswer> upsell(@AuthenticationPrincipal SessionUser principal, @RequestBody UpsellAsk body) {
		return noStore(new UpsellAnswer(upsells.claim(currentUser.of(principal).id(), body.surface(),
				!Boolean.FALSE.equals(body.proactive()))));
	}

	record SimulationBody(String flow) {
	}

	@Operation(summary = "The simulator reached the last step of a flow (onboarding step c)")
	@PostMapping("/api/onboarding/simulation")
	ResponseEntity<OnboardingBody> simulation(@AuthenticationPrincipal SessionUser principal,
			@RequestBody(required = false) SimulationBody body) {
		return noStore(OnboardingBody.of(onboarding.simulationDone(currentUser.of(principal).id())));
	}

	@PostMapping("/api/onboarding/dismiss")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void dismiss(@AuthenticationPrincipal SessionUser principal) {
		onboarding.dismiss(currentUser.of(principal).id());
	}

	/** {@code detail}: the surface (question, mock, runner, review, sql, checklist…) or the checkout's plan. */
	record EventBody(String event, String detail) {
	}

	@Operation(summary = "Funnel event from the browser: upsell_shown (older web; now POST /api/upsell), checkout_opened, checkout_plan_selected, checkout_qr_shown, checkout_copied, checkout_left, checkout_exit_reason, checkout_fallback_shown, checkout_fallback_clicked, checkout_max_steer_shown, checkout_max_steer_clicked, challenge_viewed, ranking_viewed, activation_started, activation_completed, community_clicked, first_card_learned, starter_mail_clicked, ai_card_viewed, ai_card_submitted, ai_card_upsell_clicked, jd_read, jd_saved, jd_shared, mentor_viewed or mentor_sent (once per member, detail and day)")
	@PostMapping("/api/funnel/events")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void event(@AuthenticationPrincipal SessionUser principal, @RequestBody EventBody body) {
		FunnelEvent event = browserEvent(body.event());
		funnel.record(currentUser.of(principal).id(), event, body.detail());
	}

	/** {@code detail}: the estimated level for quick_test_finished, the level the ad asks for with jd_read, otherwise ignored. */
	record GuestActionBody(String event, String detail) {
	}

	@Operation(summary = "Public: a guest started, finished or shared the quick level test (quick_test_started | quick_test_finished, detail junior | middle | quick_test_shared) or the on-call game (night_shift_started | night_shift_finished | night_shift_shared), made a study plan from a job ad (jd_read, detail junior | middle | senior | jd_saved | jd_shared), or opened the Mentor 1:1 page and sent its form (mentor_viewed | mentor_sent). Always 204; signed-in members, bots, repeats and unknown events are not counted")
	@PostMapping("/api/funnel/guest")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void guestAction(@AuthenticationPrincipal SessionUser principal, @RequestBody GuestActionBody body,
			HttpServletRequest request) {
		if (principal == null) {
			guestFunnel.record(body.event(), body.detail(), ClientIp.of(request),
					request.getHeader(HttpHeaders.USER_AGENT));
		}
	}

	/** {@code guest}: what the proxy knows of the browser (IP and user agent); hashed with a secret, never stored. */
	record GuestEventBody(String event, String detail, String guest) {
	}

	@Operation(summary = "Web proxy only: a guest was shown an upsell (locked Pro question)")
	@PostMapping("/api/internal/funnel")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void guestEvent(@RequestBody GuestEventBody body) {
		FunnelEvent event = browserEvent(body.event());
		if (body.guest() == null || body.guest().isBlank() || body.guest().length() > 600) {
			throw new InvalidInputException("guest is required");
		}
		funnel.recordGuest(body.guest(), event, body.detail());
	}

	@Operation(summary = "Public: count a Discord invite click (community_clicked, detail = footer | home | pro | fab | sidebar | mentor, anything else = other) and redirect 302 to the invite. Members by session, guests as a keyed day hash; bots not counted; guests capped per address and day")
	@GetMapping("/api/go/discord")
	ResponseEntity<Void> discord(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String from, HttpServletRequest request) {
		try {
			communityClicks.click(principal == null ? null : principal.id(), from, ClientIp.of(request),
					request.getHeader(HttpHeaders.USER_AGENT));
		}
		catch (RuntimeException ex) {
			// Counting is secondary: the member still lands on Discord.
			log.warn("Discord click not counted: {}", ex.toString());
		}
		return ResponseEntity.status(HttpStatus.FOUND)
			.location(URI.create(CommunityClick.DISCORD_INVITE))
			.cacheControl(CacheControl.noStore())
			.header("X-Robots-Tag", "noindex, nofollow")
			.build();
	}

	@GetMapping("/api/admin/funnel")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<FunnelReport> report() {
		return noStore(funnel.report());
	}

	private static FunnelEvent browserEvent(String key) {
		return FunnelEvent.fromKey(key)
			.filter(FunnelEvent::fromBrowser)
			.orElseThrow(() -> new InvalidInputException("event is not a browser funnel event"));
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
