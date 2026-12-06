package com.vinhnq.api.profile.web;

import com.vinhnq.api.profile.application.LeaderboardService;
import com.vinhnq.api.profile.application.ProfileService;
import com.vinhnq.api.profile.domain.LeaderboardMetric;
import com.vinhnq.api.profile.domain.LeaderboardPeriod;
import com.vinhnq.api.profile.domain.LeaderboardRow;
import com.vinhnq.api.profile.domain.ProfileSettings;
import com.vinhnq.api.profile.domain.PublicProfile;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public profile and leaderboard reads are open and cacheable; the settings need a session. */
@RestController
@Tag(name = "Profiles", description = "Opt-in public learning profiles and the opt-out, anonymous leaderboard")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProfileController {

	private static final Duration PROFILE_CACHE = Duration.ofMinutes(5);

	private static final Duration BOARD_CACHE = Duration.ofMinutes(1);

	private final ProfileService profiles;

	private final LeaderboardService leaderboard;

	/** {@code leaderboardHidden}: null on a PUT keeps the current switch (older clients do not send it). */
	record SettingsBody(@Size(max = 30) String username, @NotNull Boolean isPublic, Boolean leaderboardHidden) {

		static SettingsBody from(ProfileSettings s) {
			return new SettingsBody(s.username(), s.isPublic(), s.leaderboardHidden());
		}

	}

	record LeaderboardResponse(String period, String metric, List<LeaderboardRow> items, Integer nextCursor,
			Instant computedAt) {
	}

	@GetMapping("/api/me/profile")
	SettingsBody settings(@AuthenticationPrincipal SessionUser principal) {
		return SettingsBody.from(profiles.settings(principal.id()));
	}

	/**
	 * Choose a username, switch the profile public or private (private keeps the member on the boards, anonymously)
	 * and/or hide from every leaderboard.
	 */
	@PutMapping("/api/me/profile")
	SettingsBody update(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody SettingsBody body) {
		return SettingsBody.from(
				profiles.update(principal.id(), body.username(), body.isPublic(), body.leaderboardHidden()));
	}

	/** The member's alias and standings, to mark "Bạn" on the public (cacheable, anonymous) board. Never cached. */
	@GetMapping("/api/me/leaderboard")
	ResponseEntity<LeaderboardService.Me> myLeaderboard(@AuthenticationPrincipal SessionUser principal) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(leaderboard.me(principal.id()));
	}

	/** "Đã hiểu": the one-time leaderboard notice is not shown again. */
	@PostMapping("/api/me/leaderboard/notice/dismiss")
	ResponseEntity<Void> dismissNotice(@AuthenticationPrincipal SessionUser principal) {
		leaderboard.dismissNotice(principal.id());
		return ResponseEntity.noContent().build();
	}

	/** "Ẩn tôi": hide from every board and dismiss the notice. */
	@PostMapping("/api/me/leaderboard/notice/hide")
	ResponseEntity<Void> hideFromNotice(@AuthenticationPrincipal SessionUser principal) {
		leaderboard.hideAndDismiss(principal.id());
		return ResponseEntity.noContent().build();
	}

	/** 404 for private, disabled and unknown profiles alike. */
	@GetMapping("/api/profiles/{username}")
	PublicProfile profile(@PathVariable String username, HttpServletResponse response) {
		PublicProfile profile = profiles.publicProfile(username);
		HttpCaching.publicFor(response, PROFILE_CACHE);
		return profile;
	}

	@GetMapping("/api/leaderboard")
	LeaderboardResponse leaderboard(@RequestParam(defaultValue = "week") String period,
			@RequestParam(defaultValue = "streak") String metric,
			@RequestParam(defaultValue = "0") @Min(0) int cursor, HttpServletResponse response) {
		LeaderboardPeriod p;
		LeaderboardMetric m;
		try {
			p = LeaderboardPeriod.valueOf(period.toUpperCase(Locale.ROOT));
			m = LeaderboardMetric.valueOf(metric.toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException ex) {
			throw new InvalidInputException("period is week|all, metric is streak|questions");
		}
		LeaderboardService.Page page = leaderboard.page(p, m, cursor);
		HttpCaching.publicFor(response, BOARD_CACHE);
		return new LeaderboardResponse(p.name().toLowerCase(Locale.ROOT), m.name().toLowerCase(Locale.ROOT),
				page.items(), page.nextCursor(), page.computedAt());
	}

}
