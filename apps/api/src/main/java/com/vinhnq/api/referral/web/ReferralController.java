package com.vinhnq.api.referral.web;

import com.vinhnq.api.referral.application.ReferralService;
import com.vinhnq.api.referral.domain.ReferralCode;
import com.vinhnq.api.referral.domain.ReferralOverview;
import com.vinhnq.api.referral.domain.ReferralRules;
import com.vinhnq.api.referral.domain.ReferralStats;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Referrals", description = "Personal invite link, its rewards, and the admin overview")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReferralController {

	private final ReferralService referrals;

	private final AppProperties app;

	/**
	 * @param link the personal invite link
	 * @param joined friends who studied enough and were rewarded
	 * @param pending friends who signed up and have not been rewarded yet (verify, then study)
	 * @param daysEarned Pro days earned from invites, all time
	 * @param daysLeft Pro days still to earn from invites, ever (of {@code dayCap})
	 * @param monthRewardsLeft rewarded invites still allowed this calendar month
	 * @param minQuestions interview questions the friend must learn ...
	 * @param minActiveDays ... on this many different days ...
	 * @param windowDays ... within this many days of signing up
	 */
	record MyReferral(String code, String link, long joined, long pending, long daysEarned, int daysLeft,
			int monthRewardsLeft, int rewardDays, int dayCap, int minQuestions, int minActiveDays, int windowDays) {
	}

	/**
	 * The caller's invite link and numbers (the code is created on first call). Also marks this browser as the
	 * referrer's ({@code sr_rr}), so a second account made here with the same link is not paid.
	 */
	@GetMapping("/api/me/referral")
	ResponseEntity<MyReferral> mine(@AuthenticationPrincipal SessionUser principal) {
		String code = referrals.codeFor(principal.id());
		ReferralStats stats = referrals.statsOf(principal.id());
		MyReferral body = new MyReferral(code, app.baseUrl() + "/?ref=" + ReferralCode.LINK_PREFIX + code,
				stats.joined(), stats.pending(), stats.daysEarned(), stats.daysLeft(), stats.monthRewardsLeft(),
				ReferralRules.REWARD_DAYS, ReferralRules.LIFETIME_DAY_CAP, ReferralRules.MIN_QUESTIONS,
				ReferralRules.MIN_ACTIVE_DAYS, ReferralRules.WINDOW_DAYS);
		ResponseCookie marker = ResponseCookie.from(ReferralCookies.REFERRER, code)
			.path("/")
			.maxAge(Duration.ofDays(365))
			.httpOnly(true)
			.secure(app.cookieSecure())
			.sameSite("Lax")
			.build();
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.header(HttpHeaders.SET_COOKIE, marker.toString())
			.body(body);
	}

	@GetMapping("/api/admin/referrals")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<ReferralOverview> overview() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(referrals.overview());
	}

}
