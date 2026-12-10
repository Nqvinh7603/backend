package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.leveltest.application.LevelTestBoard;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.application.LevelTestTiers;
import com.vinhnq.api.leveltest.domain.LevelTest;
import com.vinhnq.api.leveltest.domain.LevelTest.AreaScore;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Status;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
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
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Java backend level test, signed-in members only, behind {@link Flag#LEVEL_TEST} (404 for everyone else
 * until launch). Round 1 hands out one question at a time (slug and shown option order, never the right option);
 * the web app renders its text after asking this API with the member's session. The public result endpoint (share
 * page) has level and score only.
 */
@RestController
@Tag(name = "Level test", description = "Java backend level test: rounds, result, share, weekly board")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class LevelTestController {

	private static final Pattern PUBLIC_ID = Pattern.compile("[a-z0-9]{6,16}");

	private static final Duration SHARE_CACHE = Duration.ofMinutes(5);

	private static final int MAX_SOURCE_CHARS = 65_536;

	private final LevelTestService levelTests;

	private final LevelTestBoard board;

	private final FeatureFlags flags;

	private final LevelTestTiers tiers;

	private final Clock clock;

	// --- responses ------------------------------------------------------------------------------------------

	/** {@code order}[k] = the original option shown at k (the web app lays the option texts out in this order). */
	record CurrentQuestion(int position, String slug, String topic, String level, int options, List<Integer> order,
			Instant servedAt, Instant deadline) {
	}

	record CodeRound(String problem, Instant startedAt, Instant deadline) {
	}

	record AreaResponse(String area, int correct, int total, int percent) {
	}

	/** {@code weakArea} for everyone; the rest of the report comes from {@code /report}. */
	record ResultResponse(int score, String level, int mcqCorrect, int mcqScore, Integer codeScore, Integer codePassed,
			Integer codeTotal, boolean verified, AreaResponse weakArea, Integer seconds, LocalDate weekStart) {
	}

	record AttemptResponse(String id, String lang, String tier, String status, int total, int answered,
			Instant startedAt, Instant serverNow, int secondsPerQuestion, CurrentQuestion current, CodeRound code,
			ResultResponse result, boolean shared) {
	}

	/**
	 * {@code tier}: free | pro (Max runs as Pro); {@code max}: Max is active (one attempt every 3 days, verified-level
	 * badge); {@code maxVisible}: the member may see Max (launched, or staff preview), so the page shows its card.
	 */
	record EligibilityResponse(String tier, boolean canStart, Instant nextStartAt, String openAttempt,
			int questions, int secondsPerQuestion, int codeMinutes, AttemptResponse latest,
			List<LevelTest.HistoryPoint> history, boolean max, boolean maxVisible) {
	}

	record MissedResponse(int position, String slug, String topic, String area, String level, int answer,
			Integer pick, boolean timedOut, List<Integer> options) {
	}

	record SuggestionResponse(String slug, String topic, String area, String level, String titleVi, String titleEn,
			boolean free) {
	}

	record ReportResponse(AttemptResponse attempt, boolean full, List<AreaResponse> areas, List<MissedResponse> missed,
			List<SuggestionResponse> next, Integer weeklyRank) {
	}

	record SharedResponse(String id, String lang, String level, int score, int mcqCorrect, int total,
			Integer codeScore, boolean verified, Integer weeklyRank, Instant finishedAt) {
	}

	record BoardResponse(LocalDate weekStart, LocalDate weekEnd, List<LevelTest.BoardRow> rows) {
	}

	record StartRequest(String lang) {
	}

	record AnswerRequest(Integer position, Integer option) {
	}

	record SignalsRequest(Integer focusLosses, Integer fullscreenExits, Integer pasteAttempts, Integer maxInsert) {
	}

	record RunRequest(String mode, String source) {
	}

	record FinishCodeRequest(String source) {
	}

	record RunResponse(String id, String status) {
	}

	record ShareResponse(String id) {
	}

	/** {@code maxLaunched}: Pro Max is launched, so every viewer (guests too) sees its card. */
	record EnabledResponse(boolean enabled, boolean maxLaunched) {
	}

	// --- endpoints ------------------------------------------------------------------------------------------

	@Operation(summary = "Whether the level test is launched for everyone (guests read this; staff see it earlier)")
	@GetMapping("/api/level-test/enabled")
	EnabledResponse enabled(HttpServletResponse response) {
		HttpCaching.publicFor(response, Duration.ofMinutes(1));
		return new EnabledResponse(flags.isOpenToEveryone(Flag.LEVEL_TEST), tiers.maxLaunched());
	}

	@Operation(summary = "The member's eligibility (tier limits), latest attempt and level history")
	@GetMapping("/api/level-test/me")
	ResponseEntity<EligibilityResponse> me(Authentication authentication) {
		long userId = member(authentication);
		Instant now = clock.instant();
		LevelTest.Eligibility e = levelTests.eligibility(userId, now);
		AttemptResponse latest = levelTests.current(userId, now).map(a -> view(a, now)).orElse(null);
		return noStore(new EligibilityResponse(e.tier().key(), e.canStart(), e.nextStartAt(), e.openAttempt(),
				LevelTestRules.QUESTIONS, LevelTestRules.SECONDS_PER_QUESTION,
				(int) LevelTestRules.CODE_DURATION.toMinutes(), latest, levelTests.history(userId), e.max(),
				e.maxVisible()));
	}

	@Operation(summary = "Start an attempt (or get the open one); 429 level_test_limit before the tier allows it")
	@PostMapping("/api/level-test/attempts")
	ResponseEntity<AttemptResponse> start(Authentication authentication,
			@RequestBody(required = false) StartRequest body) {
		long userId = member(authentication);
		String lang = body != null && "en".equals(body.lang()) ? "en" : "vi";
		Instant now = clock.instant();
		return ResponseEntity.status(HttpStatus.CREATED)
			.cacheControl(CacheControl.noStore())
			.body(view(levelTests.start(userId, lang, now), now));
	}

	@GetMapping("/api/level-test/attempts/{id}")
	ResponseEntity<AttemptResponse> attempt(Authentication authentication, @PathVariable String id) {
		long userId = member(authentication);
		Instant now = clock.instant();
		return noStore(view(levelTests.mine(userId, checkId(id), now), now));
	}

	@Operation(summary = "Answer the current question with the option shown at `option` (null = skip)")
	@PostMapping("/api/level-test/attempts/{id}/answer")
	ResponseEntity<AttemptResponse> answer(Authentication authentication, @PathVariable String id,
			@RequestBody AnswerRequest body) {
		long userId = member(authentication);
		if (body == null || body.position() == null) {
			throw new InvalidInputException("position is required");
		}
		Instant now = clock.instant();
		return noStore(view(levelTests.answer(userId, checkId(id), body.position(), body.option(), now), now));
	}

	@Operation(summary = "Report anti-cheat counters (totals so far)")
	@PostMapping("/api/level-test/attempts/{id}/signals")
	ResponseEntity<Void> signals(Authentication authentication, @PathVariable String id,
			@RequestBody SignalsRequest body) {
		long userId = member(authentication);
		if (body != null) {
			levelTests.signals(userId, checkId(id), new LevelTest.Signals(orZero(body.focusLosses()),
					orZero(body.fullscreenExits()), orZero(body.pasteAttempts()), orZero(body.maxInsert())));
		}
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "Round 2: run the examples (RUN) or all tests (SUBMIT); poll GET /api/code/runs/{id}")
	@PostMapping("/api/level-test/attempts/{id}/code/runs")
	ResponseEntity<RunResponse> run(Authentication authentication, @PathVariable String id,
			@RequestBody RunRequest body) {
		long userId = member(authentication);
		if (body == null || body.source() == null || body.source().length() > MAX_SOURCE_CHARS) {
			throw new InvalidInputException("source is required (at most 64 KB)");
		}
		RunMode mode = "SUBMIT".equals(body.mode()) ? RunMode.SUBMIT : RunMode.RUN;
		CodeJob job = levelTests.run(userId, checkId(id), mode, body.source(), clock.instant());
		return ResponseEntity.status(HttpStatus.ACCEPTED)
			.cacheControl(CacheControl.noStore())
			.body(new RunResponse(job.id().toString(), job.status().name()));
	}

	@Operation(summary = "Round 2: finish with the final source (409 grading while a submission is still running)")
	@PostMapping("/api/level-test/attempts/{id}/code/finish")
	ResponseEntity<AttemptResponse> finishCode(Authentication authentication, @PathVariable String id,
			@RequestBody(required = false) FinishCodeRequest body) {
		long userId = member(authentication);
		String source = body == null ? null : body.source();
		if (source != null && source.length() > MAX_SOURCE_CHARS) {
			throw new InvalidInputException("source is at most 64 KB");
		}
		Instant now = clock.instant();
		return noStore(view(levelTests.finishCode(userId, checkId(id), source, now), now));
	}

	@Operation(summary = "The owner's report: Free = level, score, weakest area; Pro = every area, missed questions, plan")
	@GetMapping("/api/level-test/attempts/{id}/report")
	ResponseEntity<ReportResponse> report(Authentication authentication, @PathVariable String id) {
		long userId = member(authentication);
		Instant now = clock.instant();
		LevelTest.Report r = levelTests.report(userId, checkId(id), now);
		return noStore(new ReportResponse(view(r.attempt(), now), r.full(),
				r.full() ? r.grade().areas().stream().map(LevelTestController::area).toList() : List.of(),
				r.missed()
					.stream()
					.map(m -> new MissedResponse(m.position(), m.slug(), m.topic(), m.area().key(), m.level(),
							m.answer(), m.pick(), m.timedOut(), m.options()))
					.toList(),
				r.next()
					.stream()
					.map(s -> new SuggestionResponse(s.slug(), s.topic(), s.area().key(), s.level(), s.titleVi(),
							s.titleEn(), s.free()))
					.toList(),
				r.weeklyRank()));
	}

	@PostMapping("/api/level-test/attempts/{id}/share")
	ResponseEntity<ShareResponse> share(Authentication authentication, @PathVariable String id) {
		long userId = member(authentication);
		return noStore(new ShareResponse(levelTests.share(userId, checkId(id), clock.instant())));
	}

	@Operation(summary = "Public result of a finished attempt (share page): level, score, verified, weekly rank")
	@GetMapping("/api/level-test/results/{id}")
	SharedResponse result(@PathVariable String id, HttpServletResponse response) {
		LevelTest.Shared s = levelTests.shared(checkId(id))
			.orElseThrow(() -> new NotFoundException("No level test result " + id));
		HttpCaching.publicFor(response, SHARE_CACHE);
		return new SharedResponse(s.publicId(), s.lang(), s.level().key(), s.score(), s.mcqCorrect(), s.total(),
				s.codeScore(), s.verified(), s.weeklyRank(), s.finishedAt());
	}

	@Operation(summary = "Weekly board (Mon–Sun, Vietnam): verified Pro attempts by score, then shorter time")
	@GetMapping("/api/level-test/leaderboard")
	ResponseEntity<BoardResponse> leaderboard(Authentication authentication,
			@RequestParam(defaultValue = "current") String week) {
		member(authentication);
		Instant now = clock.instant();
		LocalDate start = switch (week) {
			case "current" -> LevelTestRules.weekStart(now);
			case "previous" -> LevelTestBoard.previousWeek(now);
			default -> throw new InvalidInputException("week is current|previous");
		};
		return noStore(new BoardResponse(start, start.plusDays(6), board.board(start, LevelTestBoard.TOP)));
	}

	// --- mapping --------------------------------------------------------------------------------------------

	static AttemptResponse view(Attempt a, Instant now) {
		CurrentQuestion current = a.current()
			.map(i -> new CurrentQuestion(i.position(), i.slug(), i.topic(), i.level(), i.options().size(), i.options(),
					i.servedAt(), i.servedAt() == null ? null : LevelTestRules.deadline(i.servedAt())))
			.orElse(null);
		CodeRound code = a.status() == Status.CODING || (a.finished() && a.codeProblem() != null)
				? new CodeRound(a.codeProblem(), a.codeStartedAt(), LevelTestService.codeDeadline(a)) : null;
		ResultResponse result = null;
		if (a.finished()) {
			LevelTest.Grade grade = LevelTestRules.grade(a.items());
			result = new ResultResponse(a.score(), a.level().key(), grade.correct(), grade.score(), a.codeScore(),
					a.codePassed(), a.codeTotal(), a.verified(), grade.weakest().map(LevelTestController::area).orElse(null),
					a.seconds(), a.weekStart());
		}
		int answered = (int) a.items().stream().filter(LevelTest.Item::answered).count();
		return new AttemptResponse(a.publicId(), a.lang(), a.tier().key(), a.status().key(), a.total(), answered,
				a.startedAt(), now, LevelTestRules.SECONDS_PER_QUESTION, current, code, result, a.sharedAt() != null);
	}

	private static AreaResponse area(AreaScore a) {
		return new AreaResponse(a.area().key(), a.correct(), a.total(), a.percent());
	}

	/** The signed-in member, or 404 when the feature is off for this session (as if it did not exist). */
	private long member(Authentication authentication) {
		if (!flags.isEnabled(Flag.LEVEL_TEST, authentication) || authentication == null
				|| !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	private static String checkId(String id) {
		if (id == null || !PUBLIC_ID.matcher(id).matches()) {
			throw new NotFoundException("No level test " + id);
		}
		return id;
	}

	private static int orZero(Integer value) {
		return value == null ? 0 : value;
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
