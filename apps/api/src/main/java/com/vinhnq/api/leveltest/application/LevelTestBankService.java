package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Range;
import com.vinhnq.api.leveltest.domain.LevelTestBank;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Counts;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Detail;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Difficulty;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Filter;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Page;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Problem;
import com.vinhnq.api.leveltest.domain.LevelTestBank.ProblemStats;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Problems;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Row;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Stats;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Thresholds;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Toggle;
import com.vinhnq.api.leveltest.persistence.LevelTestBankRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The level test bank in admin (12/12/2026): every round-1 question the builder may draw (published graded questions of
 * the seven areas) with its numbers over a range, and the round-2 writing problems. The owner turns one off / on with a
 * note; each change is audited ({@value #QUESTION_AUDIT} target {@code level_test_question:<slug>},
 * {@value #PROBLEM_AUDIT} target {@code level_test_problem:<slug>}). The bank is bounded by the authored content
 * (hundreds), so the list is built, filtered and sorted in memory from one aggregate query and paged here.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestBankService {

	public static final String QUESTION_AUDIT = "level_test.question.toggle";

	public static final String PROBLEM_AUDIT = "level_test.problem.toggle";

	public static final int NOTE_MAX = 500;

	static final int RECENT = 10;

	private final LevelTestBankRepository bank;

	private final ContentStatusService content;

	private final CodeRunService codeRuns;

	private final AuditService audit;

	// --- round 1 --------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public Page questions(Filter filter, Range range, int offset, int size, Instant now) {
		List<Row> all = rows(range, now);
		List<Row> matching = all.stream().filter(filter::test).sorted(LevelTestBank.sort(filter.sort())).toList();
		int from = Math.min(offset, matching.size());
		int to = Math.min(matching.size(), from + size);
		int enabled = (int) all.stream().filter(Row::enabled).count();
		int problems = (int) all.stream()
			.filter(r -> r.enabled() && LevelTestBank.PROBLEMS.contains(r.flag()))
			.count();
		return new Page(matching.subList(from, to), matching.size(),
				new Counts(all.size(), enabled, all.size() - enabled, problems), LevelTestBank.buckets(all),
				Thresholds.CURRENT);
	}

	@Transactional(readOnly = true)
	public Detail question(String slug, Range range, Instant now) {
		QuizQuestion q = pooled(slug, now);
		Stats stats = bank.questionStats(range, slug).stream().findFirst().orElse(Stats.none(slug));
		Toggle toggle = bank.toggles(LevelTestBank.KIND_QUESTION).get(slug);
		long[] picks = bank.picks(range, slug);
		return new Detail(row(q, stats, toggle), q.answer(), Arrays.stream(picks).boxed().toList(), stats.skipped(),
				stats.timedOut(), bank.recent(slug, RECENT), toggle);
	}

	/** Turns a question on / off for the builder (with an optional note); audited in the same transaction. */
	@Transactional
	public Detail toggleQuestion(long actorId, String slug, boolean enabled, String note, Range range, Instant now) {
		pooled(slug, now);
		String clean = clean(note);
		bank.save(LevelTestBank.KIND_QUESTION, slug, enabled, clean, actorId, now);
		audit.record(actorId, QUESTION_AUDIT, "level_test_question:" + slug, detail(enabled, clean));
		return question(slug, range, now);
	}

	private List<Row> rows(Range range, Instant now) {
		Map<String, Stats> stats = bank.questionStats(range, null)
			.stream()
			.collect(Collectors.toMap(Stats::slug, Function.identity()));
		Map<String, Toggle> toggles = bank.toggles(LevelTestBank.KIND_QUESTION);
		return pool(now).stream()
			.map(q -> row(q, stats.getOrDefault(q.slug(), Stats.none(q.slug())), toggles.get(q.slug())))
			.toList();
	}

	private static Row row(QuizQuestion q, Stats stats, Toggle toggle) {
		return LevelTestBank.row(q.slug(), q.topic(), q.level(), q.titleVi(), q.titleEn(), q.access() == Access.FREE,
				stats, toggle);
	}

	/** What the builder draws from before the switches: published graded questions of the seven areas. */
	private List<QuizQuestion> pool(Instant now) {
		return content.quizQuestions(now).stream().filter(q -> LevelTestBank.eligible(q.topic(), q.level())).toList();
	}

	private QuizQuestion pooled(String slug, Instant now) {
		return pool(now).stream()
			.filter(q -> q.slug().equals(slug))
			.findFirst()
			.orElseThrow(() -> new NotFoundException("No level test question " + slug));
	}

	// --- round 2 --------------------------------------------------------------------------------------------

	private static final List<String> DIFFICULTIES = List.of("easy", "medium", "hard");

	/**
	 * Every writing exercise round 2 may pick, easy to hard, standalone before lab parts, then the most attempts; and per
	 * difficulty how many are enabled (none enabled: the builder takes the nearest difficulty; none at all: no round 2).
	 */
	@Transactional(readOnly = true)
	public Problems problems(Range range) {
		Map<String, ProblemStats> stats = bank.problemStats(range)
			.stream()
			.collect(Collectors.toMap(ProblemStats::slug, Function.identity()));
		Map<String, Toggle> toggles = bank.toggles(LevelTestBank.KIND_PROBLEM);
		List<Problem> items = writes().stream().map(e -> {
			ProblemStats s = stats.getOrDefault(e.slug(), ProblemStats.none(e.slug()));
			Toggle toggle = toggles.get(e.slug());
			return new Problem(e.slug(), e.title("vi"), e.title("en"), e.meta().difficulty().key(), e.meta().lab() != null,
					toggle == null || toggle.enabled(), toggle == null ? null : toggle.note(), s.attempts(),
					s.submitted(), s.allPassed(), LevelTestBank.percent(s.allPassed(), s.attempts()), round(s.averagePassed()),
					round(s.averageTotal()), round(s.averageScore()));
		})
			.sorted(Comparator.comparingInt((Problem p) -> DIFFICULTIES.indexOf(p.difficulty()))
				.thenComparing(Problem::lab)
				.thenComparing(Problem::attempts, Comparator.reverseOrder())
				.thenComparing(Problem::slug))
			.toList();
		Map<String, int[]> counts = new LinkedHashMap<>();
		DIFFICULTIES.forEach(d -> counts.put(d, new int[2]));
		for (Problem p : items) {
			int[] c = counts.computeIfAbsent(p.difficulty(), k -> new int[2]);
			c[0]++;
			c[1] += p.enabled() ? 1 : 0;
		}
		return new Problems(items, counts.entrySet()
			.stream()
			.map(e -> new Difficulty(e.getKey(), e.getValue()[0], e.getValue()[1]))
			.toList());
	}

	@Transactional
	public Problems toggleProblem(long actorId, String slug, boolean enabled, String note, Range range, Instant now) {
		if (writes().stream().noneMatch(e -> e.slug().equals(slug))) {
			throw new NotFoundException("No level test problem " + slug);
		}
		String clean = clean(note);
		bank.save(LevelTestBank.KIND_PROBLEM, slug, enabled, clean, actorId, now);
		audit.record(actorId, PROBLEM_AUDIT, "level_test_problem:" + slug, detail(enabled, clean));
		return problems(range);
	}

	/** Writing exercises: what {@link LevelTestService} picks round 2 from. */
	private List<Exercise> writes() {
		return codeRuns.exercises().stream().filter(e -> e.meta().kind() == Exercise.Kind.WRITE).toList();
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private static String clean(String note) {
		String value = Optional.ofNullable(note).map(String::strip).filter(s -> !s.isEmpty()).orElse(null);
		if (value != null && value.length() > NOTE_MAX) {
			throw new InvalidInputException("note is at most " + NOTE_MAX + " characters");
		}
		return value;
	}

	private static Map<String, Object> detail(boolean enabled, String note) {
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("enabled", enabled);
		if (note != null) {
			detail.put("note", note);
		}
		return detail;
	}

	private static Double round(Double value) {
		return value == null ? null : Math.round(value * 10) / 10.0;
	}

}
