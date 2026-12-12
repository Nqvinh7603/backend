package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.coderun.domain.RunStatus;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Eligibility;
import com.vinhnq.api.leveltest.domain.LevelTest.Grade;
import com.vinhnq.api.leveltest.domain.LevelTest.HistoryPoint;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Missed;
import com.vinhnq.api.leveltest.domain.LevelTest.Report;
import com.vinhnq.api.leveltest.domain.LevelTest.Shared;
import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTest.Status;
import com.vinhnq.api.leveltest.domain.LevelTest.Suggestion;
import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestBank;
import com.vinhnq.api.leveltest.domain.LevelTestLimitException;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.domain.TestLevel;
import com.vinhnq.api.leveltest.persistence.LevelTestBankRepository;
import com.vinhnq.api.leveltest.persistence.LevelTestRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Java backend level test (v2, 09/12/2026): signed-in members only. Round 1 is timed here question by question
 * (the next question is shown only after the previous one is answered or timed out), round 2 (Pro) runs on the code
 * runner. Grading, flags and the level are decided here ({@link LevelTestRules}); right options never leave the API
 * before the attempt is finished, and then only to its Pro owner (the full report).
 */
@Slf4j
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestService {

	private static final String ID_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

	private static final int ID_LENGTH = 12;

	private static final int SUGGESTIONS_PER_AREA = 3;

	private static final int SUGGESTION_AREAS = 2;

	private static final int SIMILARITY_SAMPLE = 200;

	private static final SecureRandom RANDOM = new SecureRandom();

	private final LevelTestRepository attempts;

	private final ContentStatusService content;

	private final CodeRunService codeRuns;

	private final FunnelService funnel;

	private final LevelTestTiers tiers;

	private final LevelTestBoard board;

	private final LevelTestBankRepository bank;

	// --- start ----------------------------------------------------------------------------------------------

	@Transactional
	public Eligibility eligibility(long userId, Instant now) {
		LevelTestTiers.Resolved tier = tiers.of(userId);
		Optional<Attempt> open = attempts.open(userId).map(a -> advance(a, now)).filter(a -> !a.finished());
		Instant next = nextStart(userId, tier);
		boolean can = open.isEmpty() && (next == null || !next.isAfter(now));
		return new Eligibility(tier.tier(), can, next != null && next.isAfter(now) ? next : null,
				open.map(Attempt::publicId).orElse(null), tier.bypass(), tier.max(), tier.maxVisible());
	}

	/**
	 * A new attempt: 20 questions, the first shown now. An open attempt is returned as is (one at a time).
	 * @throws LevelTestLimitException before the tier's next allowed start
	 */
	@Transactional
	public Attempt start(long userId, String lang, Instant now) {
		Optional<Attempt> open = attempts.open(userId).map(a -> advance(a, now)).filter(a -> !a.finished());
		if (open.isPresent()) {
			return open.get();
		}
		LevelTestTiers.Resolved tier = tiers.of(userId);
		Instant next = nextStart(userId, tier);
		if (next != null && next.isAfter(now)) {
			throw new LevelTestLimitException(next);
		}
		// Questions the owner turned off in admin (Đề thi tab) are never drawn; a short (area, level) slot falls back in draw.
		Set<String> off = bank.disabled(LevelTestBank.KIND_QUESTION);
		List<Candidate> pool = content.quizQuestions(now)
			.stream()
			.filter(q -> !off.contains(q.slug()))
			.map(q -> new Candidate(q.slug(), q.topic(), q.level(), q.answer()))
			.toList();
		List<Drawn> drawn = LevelTestRules.draw(pool, attempts.seenSlugs(userId), RANDOM);
		if (drawn.isEmpty()) {
			throw new ConflictException("The level test has no questions yet");
		}
		long id = attempts.insert(newPublicId(), userId, lang, tier.tier(), drawn, now);
		funnel.record(userId, FunnelEvent.LEVEL_TEST_STARTED, tier.tier().key(), now);
		return attempts.findById(id).orElseThrow();
	}

	/** Staff (bypass) are never limited, so the owner can test on production; their attempts never rank. */
	private Instant nextStart(long userId, LevelTestTiers.Resolved tier) {
		if (tier.bypass()) {
			return null;
		}
		return attempts.lastStart(userId).map(last -> last.plus(LevelTestRules.cooldown(tier.tier(), tier.max()))).orElse(null);
	}

	// --- round 1 --------------------------------------------------------------------------------------------

	/** The member's open attempt (time-outs applied), else their latest finished one. */
	@Transactional
	public Optional<Attempt> current(long userId, Instant now) {
		Optional<Attempt> open = attempts.open(userId).map(a -> advance(a, now));
		return open.isPresent() ? open : attempts.latestDone(userId);
	}

	/** One attempt of this member, time-outs applied. */
	@Transactional
	public Attempt mine(long userId, String publicId, Instant now) {
		return advance(owned(userId, publicId), now);
	}

	/**
	 * Answers the question at {@code position} with the option shown at {@code shown} (null = skip). Late answers
	 * (past 60 s + grace) count as timed out; an answer for another position than the current one changes nothing.
	 */
	@Transactional
	public Attempt answer(long userId, String publicId, int position, Integer shown, Instant now) {
		Attempt attempt = advance(owned(userId, publicId), now);
		Optional<Item> current = attempt.current();
		if (current.isEmpty() || current.get().position() != position) {
			return attempt;
		}
		Item item = current.get();
		if (shown != null && (shown < 0 || shown >= item.options().size())) {
			throw new InvalidInputException("option is 0-3");
		}
		boolean inTime = item.servedAt() != null && LevelTestRules.inTime(item.servedAt(), now);
		Integer pick = inTime && shown != null ? item.options().get(shown) : null;
		attempts.answer(attempt.id(), position, pick, pick != null && pick == item.answer(), !inTime, now);
		return advance(attempts.findById(attempt.id()).orElseThrow(), now);
	}

	/** Raises the anti-cheat counters of an open attempt (the page reports totals; they only grow). */
	@Transactional
	public void signals(long userId, String publicId, Signals signals) {
		Attempt attempt = owned(userId, publicId);
		if (!attempt.finished()) {
			attempts.raiseSignals(attempt.id(), new Signals(clampCount(signals.focusLosses()),
					clampCount(signals.fullscreenExits()), clampCount(signals.pasteAttempts()),
					Math.clamp(signals.maxInsert(), 0, 1_000_000)));
		}
	}

	/**
	 * Applies the clock: questions past their time are closed as timed out (the next one is shown now), round 1 ends
	 * after the last question, round 2 ends when its 25 minutes (plus grace) are over.
	 */
	Attempt advance(Attempt attempt, Instant now) {
		if (attempt.status() == Status.MCQ) {
			boolean changed = false;
			for (Item item : attempt.items()) {
				if (item.answered()) {
					continue;
				}
				if (item.servedAt() == null) {
					attempts.serve(attempt.id(), item.position(), now);
					changed = true;
					break;
				}
				if (LevelTestRules.inTime(item.servedAt(), now)) {
					break;
				}
				attempts.answer(attempt.id(), item.position(), null, false, true, LevelTestRules.deadline(item.servedAt()));
				changed = true;
			}
			Attempt fresh = changed ? attempts.findById(attempt.id()).orElseThrow() : attempt;
			if (fresh.items().stream().allMatch(Item::answered)) {
				return endRoundOne(fresh, now);
			}
			return fresh;
		}
		if (attempt.status() == Status.CODING && now.isAfter(codeDeadline(attempt).plus(LevelTestRules.CODE_GRACE))) {
			return close(attempt, now, true);
		}
		return attempt;
	}

	private Attempt endRoundOne(Attempt attempt, Instant now) {
		Grade grade = LevelTestRules.grade(attempt.items());
		TestLevel level = LevelTestRules.levelOf(grade.score());
		String problem = attempt.tier() == Tier.PRO ? pickProblem(attempt.userId(), level) : null;
		Status next = problem == null ? Status.DONE : Status.CODING;
		if (next == Status.CODING) {
			attempts.finishMcq(attempt.id(), grade.correct(), grade.score(), Status.CODING, problem, now);
			attempts.startCode(attempt.id(), now);
			return attempts.findById(attempt.id()).orElseThrow();
		}
		attempts.finishMcq(attempt.id(), grade.correct(), grade.score(), Status.MCQ, null, now);
		return close(attempts.findById(attempt.id()).orElseThrow(), now, true);
	}

	// --- round 2 --------------------------------------------------------------------------------------------

	public static Instant codeDeadline(Attempt attempt) {
		Instant start = attempt.codeStartedAt() != null ? attempt.codeStartedAt() : attempt.mcqFinishedAt();
		return start.plus(LevelTestRules.CODE_DURATION);
	}

	/** Runs (examples) or submits (all tests) the member's code on the round-2 problem, within the 25 minutes. */
	@Transactional
	public CodeJob run(long userId, String publicId, RunMode mode, String source, Instant now) {
		Attempt attempt = advance(owned(userId, publicId), now);
		if (attempt.status() != Status.CODING) {
			throw new ConflictException("The coding round is not open");
		}
		if (now.isAfter(codeDeadline(attempt).plus(LevelTestRules.GRACE))) {
			throw new ConflictException("Time is up");
		}
		CodeJob job = codeRuns.submit(userId, attempt.codeProblem(), mode, source);
		attempts.addCodeRun(attempt.id(), job.id(), mode == RunMode.SUBMIT, source);
		return job;
	}

	/**
	 * Ends round 2 with the final source: the best graded submission counts. Before the deadline a submission still
	 * being graded answers 409 {@code grading} (the page asks again); after it, ungraded runs count as nothing.
	 */
	@Transactional
	public Attempt finishCode(long userId, String publicId, String source, Instant now) {
		Attempt attempt = advance(owned(userId, publicId), now);
		if (attempt.status() != Status.CODING) {
			return attempt;
		}
		if (source != null && !source.isBlank()) {
			attempts.saveSource(attempt.id(), source);
			attempt = attempts.findById(attempt.id()).orElseThrow();
		}
		return close(attempt, now, now.isAfter(codeDeadline(attempt).plus(LevelTestRules.GRACE)));
	}

	/** Grades and closes the attempt. {@code late}: ungraded runs no longer wait. */
	private Attempt close(Attempt attempt, Instant now, boolean late) {
		Integer passed = null;
		Integer total = null;
		Integer codeScore = null;
		if (attempt.status() == Status.CODING) {
			GradedRun best = null;
			for (UUID id : attempt.codeJobs()) {
				CodeRunService.RunView view = codeRuns.get(attempt.userId(), id);
				if (view.graded() == null) {
					if (!late && view.job().status() != RunStatus.FAILED) {
						throw new ConflictException("grading");
					}
					continue;
				}
				if (best == null || view.graded().passed() * Math.max(1, best.total()) > best.passed()
						* Math.max(1, view.graded().total())) {
					best = view.graded();
				}
			}
			passed = best == null ? 0 : best.passed();
			total = best == null ? 0 : best.total();
			codeScore = best == null ? 0 : LevelTestRules.percent(best.passed(), best.total());
		}
		Grade grade = LevelTestRules.grade(attempt.items());
		int score = LevelTestRules.combined(grade.score(), codeScore, attempt.tier());
		double similarity = attempt.codeSource() == null ? 0
				: LevelTestRules.maxSimilarity(attempt.codeSource(),
						attempts.otherSources(attempt.codeProblem(), attempt.userId(), SIMILARITY_SAMPLE));
		List<String> flags = LevelTestRules.flags(attempt.items(), attempt.signals(), similarity);
		TestLevel level = LevelTestRules.levelOf(score);
		int seconds = (int) Math.max(0, Duration.between(attempt.startedAt(), now).toSeconds());
		LevelTestRepository.Final f = new LevelTestRepository.Final(passed, total, codeScore, score, level,
				flags.isEmpty(), flags, seconds, LevelTestRules.weekStart(now));
		if (attempts.finish(attempt.id(), f, now)) {
			funnel.record(attempt.userId(), FunnelEvent.LEVEL_TEST_FINISHED, level.key(), now);
		}
		return attempts.findById(attempt.id()).orElseThrow();
	}

	/**
	 * A writing exercise of the level's difficulty this member did not get before, else the nearest one; problems turned
	 * off in admin are never picked (none left: no round 2, the attempt ends after round 1).
	 */
	private String pickProblem(long userId, TestLevel level) {
		Set<String> used = attempts.usedProblems(userId);
		Set<String> off = bank.disabled(LevelTestBank.KIND_PROBLEM);
		List<Exercise> writes = codeRuns.exercises()
			.stream()
			.filter(e -> e.meta().kind() == Exercise.Kind.WRITE && !off.contains(e.slug()))
			.collect(Collectors.toCollection(ArrayList::new));
		if (writes.isEmpty()) {
			return null;
		}
		Collections.shuffle(writes, RANDOM);
		List<String> order = List.of("easy", "medium", "hard");
		int target = order.indexOf(LevelTestRules.codeDifficulty(level));
		Comparator<Exercise> byFit = Comparator
			.comparingInt((Exercise e) -> used.contains(e.slug()) ? 1 : 0)
			.thenComparingInt(e -> Math.abs(order.indexOf(e.meta().difficulty().key()) - target))
			.thenComparingInt(e -> e.meta().lab() == null ? 0 : 1);
		return writes.stream().min(byFit).map(Exercise::slug).orElse(null);
	}

	// --- result ---------------------------------------------------------------------------------------------

	/**
	 * The owner's view of a finished attempt: a Free attempt shows the level, the score and the weakest area; a Pro
	 * attempt adds every missed question (with the right option), suggestions and the weekly rank.
	 */
	@Transactional(readOnly = true)
	public Report report(long userId, String publicId, Instant now) {
		Attempt attempt = owned(userId, publicId);
		if (!attempt.finished()) {
			throw new ConflictException("The level test is not finished");
		}
		Grade grade = LevelTestRules.grade(attempt.items());
		Integer rank = board.rankOf(attempt);
		if (attempt.tier() != Tier.PRO) {
			return new Report(attempt, grade, false, List.of(), List.of(), rank);
		}
		List<Missed> missed = attempt.items()
			.stream()
			.filter(i -> !Boolean.TRUE.equals(i.correct()))
			.map(i -> new Missed(i.position(), i.slug(), i.topic(), i.area(), i.level(), i.answer(), i.pick(),
					i.timedOut(), i.options()))
			.toList();
		return new Report(attempt, grade, true, missed, suggestions(attempt, grade, now), rank);
	}

	private List<Suggestion> suggestions(Attempt attempt, Grade grade, Instant now) {
		List<LevelTestArea> weak = grade.weakToStrong().stream().limit(SUGGESTION_AREAS).map(a -> a.area()).toList();
		if (weak.isEmpty() || attempt.level() == null) {
			return List.of();
		}
		Set<String> asked = attempt.items().stream().map(Item::slug).collect(Collectors.toSet());
		List<String> levels = LevelTestRules.nextLevels(attempt.level());
		List<QuizQuestion> pool = new ArrayList<>(content.quizQuestions(now));
		Collections.shuffle(pool, new Random(attempt.id()));
		pool.sort(Comparator.comparing((QuizQuestion q) -> q.access() != Access.FREE)
			.thenComparingInt(q -> levels.indexOf(q.level())));
		Map<LevelTestArea, List<QuizQuestion>> byArea = pool.stream()
			.filter(q -> !asked.contains(q.slug()) && levels.contains(q.level()))
			.filter(q -> LevelTestArea.ofTopic(q.topic()).filter(weak::contains).isPresent())
			.collect(Collectors.groupingBy(q -> LevelTestArea.ofTopic(q.topic()).orElseThrow()));
		List<Suggestion> next = new ArrayList<>();
		for (LevelTestArea area : weak) {
			byArea.getOrDefault(area, List.of())
				.stream()
				.limit(SUGGESTIONS_PER_AREA)
				.map(q -> new Suggestion(q.slug(), q.topic(), area, q.level(), q.titleVi(), q.titleEn(),
						q.access() == Access.FREE))
				.forEach(next::add);
		}
		return next;
	}

	/** Marks a finished attempt as shared (first time counts in the funnel); returns its public id. */
	@Transactional
	public String share(long userId, String publicId, Instant now) {
		Attempt attempt = owned(userId, publicId);
		if (!attempt.finished()) {
			throw new ConflictException("Finish the level test before sharing it");
		}
		if (attempts.markShared(attempt.id(), now)) {
			funnel.record(userId, FunnelEvent.LEVEL_TEST_SHARED, attempt.tier().key(), now);
		}
		return attempt.publicId();
	}

	/** The share page: level, score, verified mark and weekly rank of a finished attempt, nothing else. */
	@Transactional(readOnly = true)
	public Optional<Shared> shared(String publicId) {
		return attempts.findByPublicId(publicId)
			.filter(Attempt::finished)
			.map(a -> new Shared(a.publicId(), a.lang(), a.level(), a.score(), a.mcqCorrect() == null ? 0 : a.mcqCorrect(),
					a.total(), a.codeScore(), a.verified(), board.rankOf(a), a.finishedAt()));
	}

	/** Weak areas of the member's latest finished attempt as interview topics (the prep plan studies them first). */
	@Transactional(readOnly = true)
	public Optional<WeakSpots> weakSpots(long userId) {
		return attempts.history(userId, 1)
			.stream()
			.findFirst()
			.flatMap(point -> attempts.findByPublicId(point.publicId()))
			.map(attempt -> new WeakSpots(attempt.level() == null ? null : attempt.level().key(),
					LevelTestRules.grade(attempt.items())
						.weakToStrong()
						.stream()
						.flatMap(score -> score.area().topics().stream())
						.toList()));
	}

	/** Every interview topic the level test covers, area by area (the prep plan's default topics). */
	public static List<String> coveredTopics() {
		return Arrays.stream(LevelTestArea.values()).flatMap(a -> a.topics().stream()).toList();
	}

	@Transactional(readOnly = true)
	public List<HistoryPoint> history(long userId) {
		return attempts.history(userId, 30);
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private Attempt owned(long userId, String publicId) {
		return attempts.findByPublicId(publicId)
			.filter(a -> a.userId() == userId)
			.orElseThrow(() -> new NotFoundException("No level test " + publicId));
	}

	private static int clampCount(int value) {
		return Math.clamp(value, 0, 10_000);
	}

	private static String newPublicId() {
		StringBuilder id = new StringBuilder(ID_LENGTH);
		for (int i = 0; i < ID_LENGTH; i++) {
			id.append(ID_ALPHABET.charAt(RANDOM.nextInt(ID_ALPHABET.length())));
		}
		return id.toString();
	}

}
