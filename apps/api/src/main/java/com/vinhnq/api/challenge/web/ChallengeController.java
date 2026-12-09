package com.vinhnq.api.challenge.web;

import com.vinhnq.api.challenge.application.DailyChallengeService;
import com.vinhnq.api.challenge.domain.Challenge;
import com.vinhnq.api.challenge.domain.ChallengeRules;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Daily challenge. Today's item and the weekly ranking are public and briefly cacheable (the same for every guest);
 * a member's own state and answers need a session.
 */
@RestController
@Tag(name = "Daily challenge", description = "One free item a day, challenge streak and weekly ranking")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ChallengeController {

	private static final Duration PUBLIC_CACHE = Duration.ofMinutes(1);

	private final DailyChallengeService challenges;

	private final Clock clock;

	@Operation(summary = "Today's challenge (Vietnam day), the same for everyone")
	@GetMapping("/api/challenge/today")
	Challenge.Today today(HttpServletResponse response) {
		Challenge.Today today = challenges.today(clock.instant())
			.orElseThrow(() -> new NotFoundException("No challenge today"));
		// Never cached past Vietnam midnight: the next day's challenge opens then.
		long untilRollover = Duration.between(clock.instant(), today.endsAt()).toSeconds();
		HttpCaching.publicFor(response, Duration.ofSeconds(Math.clamp(untilRollover, 1, PUBLIC_CACHE.toSeconds())));
		return today;
	}

	@GetMapping("/api/challenge/me")
	ResponseEntity<Challenge.Status> me(@AuthenticationPrincipal SessionUser principal) {
		return noStore(challenges.status(principal.id(), clock.instant()));
	}

	record QuizAnswer(Boolean correct) {
	}

	@Operation(summary = "The member answered today's quiz (first answer sets the first-try bonus)")
	@PostMapping("/api/challenge/quiz")
	ResponseEntity<Challenge.Status> quiz(@AuthenticationPrincipal SessionUser principal, @RequestBody QuizAnswer body) {
		if (body == null || body.correct() == null) {
			throw new InvalidInputException("correct is required");
		}
		return noStore(challenges.answerQuiz(principal.id(), body.correct(), clock.instant()).status());
	}

	record RankingResponse(String week, LocalDate from, LocalDate to, List<Challenge.RankingRow> items) {
	}

	@Operation(summary = "Weekly challenge ranking (Mon-Sun, Vietnam): top 20 this week, or last week's top 3")
	@GetMapping("/api/challenge/ranking")
	RankingResponse ranking(@RequestParam(defaultValue = "current") String week, HttpServletResponse response) {
		Instant now = clock.instant();
		LocalDate monday = ChallengeRules.weekStart(ChallengeRules.day(now));
		boolean previous = switch (week) {
			case "current" -> false;
			case "previous" -> true;
			default -> throw new InvalidInputException("week is current|previous");
		};
		LocalDate from = previous ? monday.minusWeeks(1) : monday;
		List<Challenge.RankingRow> rows = challenges.ranking(from, previous ? DailyChallengeService.PREVIOUS_TOP
				: DailyChallengeService.TOP);
		HttpCaching.publicFor(response, PUBLIC_CACHE);
		return new RankingResponse(previous ? "previous" : "current", from, from.plusDays(6), rows);
	}

	@GetMapping("/api/admin/challenge")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<List<Challenge.Day>> admin() {
		return noStore(challenges.recentDays(clock.instant()));
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
