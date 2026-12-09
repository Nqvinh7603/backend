package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.application.LevelTestService.Caller;
import com.vinhnq.api.leveltest.domain.LevelTest;
import com.vinhnq.api.leveltest.domain.LevelTest.AreaScore;
import com.vinhnq.api.leveltest.domain.LevelTest.Report;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Free level test, no sign-up. The browser's attempt is the opaque token in the httpOnly cookie {@value #COOKIE}
 * (path /api/level-test, 30 days); answers are graded here and the right options are never sent before that. The
 * share endpoint returns level and score only. The web app reads the drawn slugs of an open attempt over the
 * internal endpoint to show their quiz text.
 */
@RestController
@Tag(name = "Level test", description = "Free Java backend level test: draw, grade, claim, share")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class LevelTestController {

	static final String COOKIE = "sr_lt";

	private static final Pattern PUBLIC_ID = Pattern.compile("[a-z0-9]{6,16}");

	private static final Duration SHARE_CACHE = Duration.ofMinutes(5);

	private final LevelTestService levelTests;

	private final AppProperties app;

	private final Clock clock;

	record StartRequest(String lang) {
	}

	record ItemResponse(String slug, String topic, String area, String level) {
	}

	record AreaResponse(String area, int correct, int total, int percent) {
	}

	record MissedResponse(String slug, String topic, String area, String level, String titleVi, String titleEn,
			boolean skipped) {
	}

	record SuggestionResponse(String slug, String topic, String area, String level, String titleVi, String titleEn,
			boolean free) {
	}

	/**
	 * {@code areas}, {@code missed} and {@code next} are filled only when {@code full}; a guest sees the level, the
	 * score and the weakest area.
	 */
	record ResultResponse(int correct, int total, int score, String level, AreaResponse weakArea, boolean full,
			boolean claimable, List<AreaResponse> areas, List<MissedResponse> missed, List<SuggestionResponse> next) {
	}

	/** {@code items} only while in progress (no answers); {@code result} only once finished. */
	record AttemptResponse(String id, String lang, Instant startedAt, Instant finishedAt, int minutes, int total,
			boolean shared, List<ItemResponse> items, ResultResponse result) {
	}

	record Pick(String slug, Integer pick) {
	}

	record FinishRequest(List<Pick> answers, Integer seconds) {
	}

	record ShareResponse(String id) {
	}

	record SharedResponse(String id, String lang, String level, int correct, int total, int score,
			Instant finishedAt) {
	}

	@Operation(summary = "Start a level test (guest or member); sets the attempt cookie")
	@PostMapping("/api/level-test/attempts")
	ResponseEntity<AttemptResponse> start(@AuthenticationPrincipal SessionUser principal,
			@RequestBody(required = false) StartRequest body, HttpServletRequest request) {
		String lang = body != null && "en".equals(body.lang()) ? "en" : "vi";
		LevelTest.Started started = levelTests.start(caller(principal, request), lang, clock.instant());
		ResponseCookie cookie = ResponseCookie.from(COOKIE, started.token())
			.path("/api/level-test")
			.maxAge(Duration.ofDays(30))
			.httpOnly(true)
			.secure(app.cookieSecure())
			.sameSite("Lax")
			.build();
		Report report = new Report(started.attempt(), null, principal != null, false, List.of(), List.of());
		return ResponseEntity.status(HttpStatus.CREATED)
			.cacheControl(CacheControl.noStore())
			.header(HttpHeaders.SET_COOKIE, cookie.toString())
			.body(view(report));
	}

	@Operation(summary = "This browser's attempt (else the member's newest): questions while open, result once done")
	@GetMapping("/api/level-test/attempts/current")
	ResponseEntity<AttemptResponse> current(@AuthenticationPrincipal SessionUser principal,
			@CookieValue(name = COOKIE, required = false) String token) {
		Report report = levelTests.current(token, userId(principal), clock.instant())
			.orElseThrow(() -> new NotFoundException("No level test in this browser"));
		return noStore(view(report));
	}

	@Operation(summary = "Submit the answers (skipped = missing or null); graded on the server")
	@PostMapping("/api/level-test/attempts/current/finish")
	ResponseEntity<AttemptResponse> finish(@AuthenticationPrincipal SessionUser principal,
			@CookieValue(name = COOKIE, required = false) String token, @RequestBody FinishRequest body,
			HttpServletRequest request) {
		if (body == null || body.answers() == null || body.answers().size() > 100) {
			throw new InvalidInputException("answers is required (at most 100)");
		}
		Map<String, Integer> picks = new HashMap<>();
		for (Pick pick : body.answers()) {
			if (pick != null && pick.slug() != null) {
				picks.put(pick.slug(), pick.pick());
			}
		}
		int seconds = body.seconds() == null ? 0 : body.seconds();
		return noStore(view(levelTests.finish(token, caller(principal, request), picks, seconds, clock.instant())));
	}

	@Operation(summary = "Claim this browser's guest attempt for the signed-in member (unlocks the full report)")
	@PostMapping("/api/level-test/attempts/current/claim")
	ResponseEntity<AttemptResponse> claim(@AuthenticationPrincipal SessionUser principal,
			@CookieValue(name = COOKIE, required = false) String token) {
		return noStore(view(levelTests.claim(token, principal.id(), clock.instant())));
	}

	@Operation(summary = "Mark this browser's finished attempt as shared; returns the public id")
	@PostMapping("/api/level-test/attempts/current/share")
	ResponseEntity<ShareResponse> share(@AuthenticationPrincipal SessionUser principal,
			@CookieValue(name = COOKIE, required = false) String token, HttpServletRequest request) {
		return noStore(new ShareResponse(levelTests.share(token, caller(principal, request), clock.instant())));
	}

	@Operation(summary = "Public result of a finished attempt (share page): level and score only")
	@GetMapping("/api/level-test/results/{id}")
	SharedResponse result(@PathVariable String id, HttpServletResponse response) {
		if (!PUBLIC_ID.matcher(id).matches()) {
			throw new NotFoundException("No level test result " + id);
		}
		LevelTest.Shared shared = levelTests.shared(id).orElseThrow(() -> new NotFoundException("No level test result " + id));
		HttpCaching.publicFor(response, SHARE_CACHE);
		return new SharedResponse(shared.publicId(), shared.lang(), shared.level().key(), shared.correct(),
				shared.total(), shared.score(), shared.finishedAt());
	}

	@Operation(summary = "Internal: drawn questions of an open attempt (the web app renders their quiz text)")
	@GetMapping("/api/internal/level-test/attempts/{id}/items")
	ResponseEntity<List<ItemResponse>> openItems(@PathVariable String id) {
		if (!PUBLIC_ID.matcher(id).matches()) {
			throw new NotFoundException("No level test in progress " + id);
		}
		return noStore(levelTests.openItems(id)
			.stream()
			.map(i -> new ItemResponse(i.slug(), i.topic(), i.area().key(), i.level()))
			.toList());
	}

	// --- mapping ---------------------------------------------------------------------------------------------

	private static AttemptResponse view(Report report) {
		LevelTest.Attempt a = report.attempt();
		List<ItemResponse> items = a.finished() ? List.of()
				: a.items().stream().map(i -> new ItemResponse(i.slug(), i.topic(), i.area().key(), i.level())).toList();
		ResultResponse result = null;
		if (report.grade() != null) {
			LevelTest.Grade g = report.grade();
			AreaResponse weak = g.weakest().map(LevelTestController::area).orElse(null);
			result = new ResultResponse(g.correct(), g.total(), g.score(), g.level().key(), weak, report.full(),
					report.claimable(), report.full() ? g.areas().stream().map(LevelTestController::area).toList() : List.of(),
					report.missed()
						.stream()
						.map(m -> new MissedResponse(m.slug(), m.topic(), m.area().key(), m.level(), m.titleVi(),
								m.titleEn(), m.skipped()))
						.toList(),
					report.next()
						.stream()
						.map(s -> new SuggestionResponse(s.slug(), s.topic(), s.area().key(), s.level(), s.titleVi(),
								s.titleEn(), s.free()))
						.toList());
		}
		return new AttemptResponse(a.publicId(), a.lang(), a.startedAt(), a.finishedAt(),
				(int) LevelTestRules.DURATION.toMinutes(), a.total(), a.sharedAt() != null, items, result);
	}

	private static AreaResponse area(AreaScore a) {
		return new AreaResponse(a.area().key(), a.correct(), a.total(), a.percent());
	}

	private static Caller caller(SessionUser principal, HttpServletRequest request) {
		return new Caller(userId(principal), ClientIp.of(request), request.getHeader(HttpHeaders.USER_AGENT));
	}

	private static Long userId(SessionUser principal) {
		return principal == null ? null : principal.id();
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
