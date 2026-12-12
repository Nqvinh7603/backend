package com.vinhnq.api.leveltest.domain;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * The level test question bank in admin (12/12/2026): every round-1 question the builder may draw with how it did, and
 * the round-2 coding problems. Rules of the labels (constants below, the tab explains them in a tooltip):
 * <ul>
 * <li>{@code no_data}: fewer than {@value #MIN_ANSWERS} answers (answered or timed out) in the range, no label yet.</li>
 * <li>{@code too_easy}: more than {@value #TOO_EASY_PERCENT}% right; {@code too_hard}: fewer than
 * {@value #TOO_HARD_PERCENT}% right.</li>
 * <li>{@code no_discrimination}: discrimination below {@value #LOW_DISCRIMINATION}. Discrimination = share right among
 * attempts in the top quarter by round-1 score minus share right in the bottom quarter (-1 to 1); it needs
 * {@value #MIN_GROUP_ANSWERS} answers in each quarter, else it is unknown and the question can still be {@code ok}.</li>
 * </ul>
 * A disabled question is never drawn. A (area, level) slot of the exam plan is {@code short} when it has fewer enabled
 * questions than the plan takes from it (the builder then takes the nearest level of the area, then the level anywhere),
 * {@code low} below {@value #BUCKET_LOW} (a member who retakes the test soon gets repeats).
 */
public final class LevelTestBank {

	public static final int TOO_EASY_PERCENT = 90;

	public static final int TOO_HARD_PERCENT = 20;

	public static final double LOW_DISCRIMINATION = 0.1;

	public static final int MIN_ANSWERS = 10;

	public static final int MIN_GROUP_ANSWERS = 3;

	public static final int BUCKET_LOW = 3;

	public static final String KIND_QUESTION = "question";

	public static final String KIND_PROBLEM = "problem";

	public static final String OK = "ok";

	public static final String NO_DATA = "no_data";

	public static final String TOO_EASY = "too_easy";

	public static final String TOO_HARD = "too_hard";

	public static final String NO_DISCRIMINATION = "no_discrimination";

	/** Labels that need a look, most urgent first (the default sort). */
	public static final List<String> PROBLEMS = List.of(TOO_HARD, NO_DISCRIMINATION, TOO_EASY);

	public static final List<String> FLAGS = List.of(TOO_HARD, NO_DISCRIMINATION, TOO_EASY, OK, NO_DATA);

	public static final List<String> SORTS = List.of("problem", "asked", "correct", "discrimination", "timeout", "time");

	private LevelTestBank() {
	}

	/** Whether the builder may draw a question of this topic and level at all (one of the seven areas, a known level). */
	public static boolean eligible(String topic, String level) {
		return LevelTestArea.ofTopic(topic).isPresent() && LevelTestRules.LEVELS.contains(level);
	}

	/**
	 * Round-1 numbers of one question over the attempts of a range. {@code asked}: answered or timed out (an open question
	 * does not count); {@code skipped}: answered with no option; {@code averageMillis}: of the answers in time.
	 * top / bottom: answers inside attempts of the top / bottom quarter by round-1 score.
	 */
	public record Stats(String slug, long asked, long correct, long timedOut, long skipped, Long averageMillis,
			long topAsked, long topCorrect, long bottomAsked, long bottomCorrect, Instant lastAskedAt) {

		public static Stats none(String slug) {
			return new Stats(slug, 0, 0, 0, 0, null, 0, 0, 0, 0, null);
		}

	}

	/** Top-quarter share right minus bottom-quarter share right, two decimals; null below the group minimum. */
	public static Double discrimination(Stats s) {
		if (s.topAsked() < MIN_GROUP_ANSWERS || s.bottomAsked() < MIN_GROUP_ANSWERS) {
			return null;
		}
		double d = (double) s.topCorrect() / s.topAsked() - (double) s.bottomCorrect() / s.bottomAsked();
		return Math.round(d * 100) / 100.0;
	}

	/** The label of a question (see the class comment); exact shares, not the rounded percent. */
	public static String flag(Stats s) {
		if (s.asked() < MIN_ANSWERS) {
			return NO_DATA;
		}
		double right = 100.0 * s.correct() / s.asked();
		if (right > TOO_EASY_PERCENT) {
			return TOO_EASY;
		}
		if (right < TOO_HARD_PERCENT) {
			return TOO_HARD;
		}
		Double d = discrimination(s);
		return d != null && d < LOW_DISCRIMINATION ? NO_DISCRIMINATION : OK;
	}

	public static Integer percent(long part, long whole) {
		return whole == 0 ? null : (int) Math.round(100.0 * part / whole);
	}

	/** A manual on / off of the owner; absent = enabled. */
	public record Toggle(boolean enabled, String note, Long updatedBy, String updatedByName, String updatedByEmail,
			Instant updatedAt) {
	}

	/** One question of the bank. {@code free}: its effective access is free (members see it in the free deck). */
	public record Row(String slug, String topic, String area, String level, String titleVi, String titleEn, boolean free,
			boolean enabled, String note, long asked, long correct, Integer correctPercent, Long averageMillis,
			Integer timeoutPercent, Double discrimination, String flag, Instant lastAskedAt) {
	}

	public static Row row(String slug, String topic, String level, String titleVi, String titleEn, boolean free,
			Stats stats, Toggle toggle) {
		return new Row(slug, topic, LevelTestArea.ofTopic(topic).map(LevelTestArea::key).orElse(null), level, titleVi,
				titleEn, free, toggle == null || toggle.enabled(), toggle == null ? null : toggle.note(),
				stats.asked(), stats.correct(), percent(stats.correct(), stats.asked()), stats.averageMillis(),
				percent(stats.timedOut(), stats.asked()), discrimination(stats), flag(stats), stats.lastAskedAt());
	}

	/**
	 * "Most problematic first": enabled before disabled (a disabled one is handled already), then by label
	 * ({@link #PROBLEMS}, ok, no data); inside a label the worst first (too hard: fewest right, no discrimination: lowest,
	 * too easy: most right), then the most answers (more evidence), then slug.
	 */
	public static final Comparator<Row> PROBLEM_FIRST = Comparator.comparing((Row r) -> !r.enabled())
		.thenComparingInt(r -> FLAGS.indexOf(r.flag()))
		.thenComparingDouble(LevelTestBank::worstFirst)
		.thenComparing(Row::asked, Comparator.reverseOrder())
		.thenComparing(Row::slug);

	private static double worstFirst(Row r) {
		return switch (r.flag()) {
			case TOO_HARD -> r.correctPercent();
			case NO_DISCRIMINATION -> r.discrimination() == null ? 0 : r.discrimination();
			case TOO_EASY -> -r.correctPercent();
			default -> 0;
		};
	}

	/** Other sorts; nulls (never asked) always last, ties by the default order. */
	public static Comparator<Row> sort(String key) {
		Comparator<Row> by = switch (key == null ? "problem" : key) {
			case "asked" -> Comparator.comparing(Row::asked, Comparator.reverseOrder());
			case "correct" -> Comparator.comparing(Row::correctPercent, Comparator.nullsLast(Comparator.naturalOrder()));
			case "discrimination" ->
				Comparator.comparing(Row::discrimination, Comparator.nullsLast(Comparator.naturalOrder()));
			case "timeout" -> Comparator.comparing(Row::timeoutPercent, Comparator.nullsLast(Comparator.reverseOrder()));
			case "time" -> Comparator.comparing(Row::averageMillis, Comparator.nullsLast(Comparator.reverseOrder()));
			default -> PROBLEM_FIRST;
		};
		return by == PROBLEM_FIRST ? by : by.thenComparing(PROBLEM_FIRST);
	}

	/**
	 * One (area, level) slot group of the exam plan: how many questions the plan takes from it per exam, how many exist,
	 * how many are enabled. state: ok | low | short (see the class comment).
	 */
	public record Bucket(String area, String level, int needed, int total, int enabled, String state) {
	}

	/** Every (area, level) the plan draws from, in plan order, from the bank rows (enabled or not). */
	public static List<Bucket> buckets(List<Row> rows) {
		Map<String, Long> needed = LevelTestRules.PLAN.stream()
			.collect(java.util.stream.Collectors.groupingBy(s -> s.area().key() + "/" + s.level(),
					java.util.LinkedHashMap::new, java.util.stream.Collectors.counting()));
		return needed.entrySet().stream().map(e -> {
			String[] key = e.getKey().split("/");
			int need = e.getValue().intValue();
			int total = 0;
			int enabled = 0;
			for (Row r : rows) {
				if (key[0].equals(r.area()) && key[1].equals(r.level())) {
					total++;
					enabled += r.enabled() ? 1 : 0;
				}
			}
			String state = enabled < need ? "short" : enabled < Math.max(need, BUCKET_LOW) ? "low" : OK;
			return new Bucket(key[0], key[1], need, total, enabled, state);
		}).toList();
	}

	/** The rules the tab shows in its tooltip (one source of truth). */
	public record Thresholds(int tooEasyPercent, int tooHardPercent, double lowDiscrimination, int minAnswers,
			int minGroupAnswers, int bucketLow, int questions) {

		public static final Thresholds CURRENT = new Thresholds(TOO_EASY_PERCENT, TOO_HARD_PERCENT, LOW_DISCRIMINATION,
				MIN_ANSWERS, MIN_GROUP_ANSWERS, BUCKET_LOW, LevelTestRules.QUESTIONS);

	}

	/** Filters of the bank list; null = any. {@code flag} also takes {@code problem} (any of {@link #PROBLEMS}). */
	public record Filter(String query, String topic, String level, Boolean enabled, String flag, String sort) {

		public Filter {
			query = query == null || query.isBlank() ? null : query.strip().toLowerCase(java.util.Locale.ROOT);
		}

		public boolean test(Row r) {
			return (query == null || r.slug().contains(query) || contains(r.titleVi()) || contains(r.titleEn()))
					&& (topic == null || topic.equals(r.topic())) && (level == null || level.equals(r.level()))
					&& (enabled == null || enabled == r.enabled())
					&& (flag == null || (flag.equals("problem") ? PROBLEMS.contains(r.flag()) : flag.equals(r.flag())));
		}

		private boolean contains(String title) {
			return title != null && title.toLowerCase(java.util.Locale.ROOT).contains(query);
		}

	}

	/** Whole-bank counts (filters do not change them). {@code problems}: enabled questions with a problem label. */
	public record Counts(int questions, int enabled, int disabled, int problems) {
	}

	public record Page(List<Row> items, long total, Counts counts, List<Bucket> buckets, Thresholds thresholds) {

		public Page {
			items = List.copyOf(items);
			buckets = List.copyOf(buckets);
		}

	}

	/** One answer of a question inside an attempt (newest first in the detail). pick: original option. */
	public record Recent(long attemptId, String publicId, long userId, String email, String name, Instant servedAt,
			Integer pick, Boolean correct, boolean timedOut, Long millis, Integer mcqScore) {
	}

	/**
	 * One question in full: its row, how many picked each original option (index 0-3), skipped and timed-out answers,
	 * the latest answers and who changed it last.
	 */
	public record Detail(Row question, int answer, List<Long> picks, long skipped, long timedOut, List<Recent> recent,
			Toggle toggle) {

		public Detail {
			picks = List.copyOf(picks);
			recent = List.copyOf(recent);
		}

	}

	// --- round 2 --------------------------------------------------------------------------------------------

	/** Round-2 numbers of one problem over the attempts of a range that reached it. */
	public record ProblemStats(String slug, long attempts, long submitted, long allPassed, Double averagePassed,
			Double averageTotal, Double averageScore) {

		public static ProblemStats none(String slug) {
			return new ProblemStats(slug, 0, 0, 0, null, null, null);
		}

	}

	/**
	 * A writing exercise the round 2 may pick. {@code lab}: part of a lab (picked only when nothing else fits);
	 * {@code passRate}: attempts whose best submission passed every test / attempts that reached it.
	 */
	public record Problem(String slug, String titleVi, String titleEn, String difficulty, boolean lab, boolean enabled,
			String note, long attempts, long submitted, long allPassed, Integer passRate, Double averagePassed,
			Double averageTotal, Double averageScore) {
	}

	/** Problems of one difficulty (easy: Junior, medium: Middle, hard: Senior) and how many are enabled. */
	public record Difficulty(String difficulty, int total, int enabled) {
	}

	public record Problems(List<Problem> items, List<Difficulty> difficulties) {

		public Problems {
			items = List.copyOf(items);
			difficulties = List.copyOf(difficulties);
		}

	}

}
