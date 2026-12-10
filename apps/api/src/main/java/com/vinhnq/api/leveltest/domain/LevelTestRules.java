package com.vinhnq.api.leveltest.domain;

import com.vinhnq.api.leveltest.domain.LevelTest.AreaScore;
import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Grade;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.random.RandomGenerator;

/**
 * Rules of the "Java backend level test" (v2, 09/12/2026).
 * <ul>
 * <li>Round 1: {@value #QUESTIONS} quiz questions by a stratified plan over the seven areas (three each, two for Redis /
 * Kafka): 7 junior, 7 mid, 6 senior, shown easy first and shuffled within a level, options shuffled. Questions the
 * member got in earlier attempts are drawn last. {@value #SECONDS_PER_QUESTION} s per question, timed on the server
 * (plus {@link #GRACE} for the network); a late answer counts as a time-out.</li>
 * <li>Round 1 score: right answers weighted junior 1, mid 2, senior 3; weight right / weight asked, 0-100.</li>
 * <li>Round 2 (Pro): one coding problem for {@link #CODE_DURATION}, difficulty from the round-1 level (Junior easy,
 * Middle medium, Senior hard); score = tests passed by the best submission / its tests, 0-100.</li>
 * <li>Combined score: Pro = 70% round 1 + 30% round 2; Free = round 1. Level: Senior from {@value #SENIOR_MIN_SCORE},
 * Middle from {@value #MIDDLE_MIN_SCORE}, Junior below.</li>
 * <li>Limits: Free one attempt per {@link #FREE_COOLDOWN}, Pro one per {@link #PRO_COOLDOWN}, Max (everything in Pro)
 * one per {@link #MAX_COOLDOWN} (from the last start).</li>
 * <li>Flags (no "verified" mark, no leaderboard, no prize): {@code too_fast} (at least {@value #TOO_FAST_COUNT} right
 * answers within {@value #TOO_FAST_MILLIS} ms each), {@code focus} (at least {@value #FOCUS_LIMIT} focus losses),
 * {@code large_insert} (one editor change of at least {@value #LARGE_INSERT} chars), {@code similar} (code at least
 * {@value #SIMILARITY_LIMIT} similar to another member's submission of the same problem).</li>
 * </ul>
 */
public final class LevelTestRules {

	public static final int QUESTIONS = 20;

	public static final int SECONDS_PER_QUESTION = 60;

	public static final Duration GRACE = Duration.ofSeconds(3);

	public static final Duration CODE_DURATION = Duration.ofMinutes(25);

	public static final Duration CODE_GRACE = Duration.ofSeconds(60);

	public static final int SENIOR_MIN_SCORE = 75;

	public static final int MIDDLE_MIN_SCORE = 45;

	public static final int MCQ_WEIGHT_PERCENT = 70;

	public static final Duration FREE_COOLDOWN = Duration.ofDays(30);

	public static final Duration PRO_COOLDOWN = Duration.ofDays(7);

	public static final Duration MAX_COOLDOWN = Duration.ofDays(3);

	public static final int TOO_FAST_COUNT = 5;

	public static final long TOO_FAST_MILLIS = 3000;

	public static final int FOCUS_LIMIT = 3;

	public static final int LARGE_INSERT = 300;

	public static final double SIMILARITY_LIMIT = 0.9;

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	public static final List<String> FLAGS = List.of("too_fast", "focus", "large_insert", "similar");

	static final List<String> LEVELS = List.of("junior", "mid", "senior");

	private static final java.util.regex.Pattern TOKEN = java.util.regex.Pattern.compile("[a-z0-9_]+|[^\\sa-z0-9_]");

	record Slot(LevelTestArea area, String level) {
	}

	static final List<Slot> PLAN = plan();

	private LevelTestRules() {
	}

	private static List<Slot> plan() {
		List<Slot> slots = new ArrayList<>();
		for (LevelTestArea area : LevelTestArea.values()) {
			List<String> levels = area == LevelTestArea.MESSAGING ? List.of("junior", "mid") : LEVELS;
			levels.forEach(level -> slots.add(new Slot(area, level)));
		}
		return List.copyOf(slots);
	}

	public static Duration cooldown(Tier tier) {
		return cooldown(tier, false);
	}

	/** {@code max}: Max is active (Max includes Pro, so an attempt still runs as {@link Tier#PRO}). */
	public static Duration cooldown(Tier tier, boolean max) {
		if (max) {
			return MAX_COOLDOWN;
		}
		return tier == Tier.PRO ? PRO_COOLDOWN : FREE_COOLDOWN;
	}

	public static int weight(String level) {
		return switch (level) {
			case "junior" -> 1;
			case "senior" -> 3;
			default -> 2;
		};
	}

	public static TestLevel levelOf(int score) {
		return score >= SENIOR_MIN_SCORE ? TestLevel.SENIOR
				: score >= MIDDLE_MIN_SCORE ? TestLevel.MIDDLE : TestLevel.JUNIOR;
	}

	/** Combined score: Pro with a coding score = 70/30, otherwise round 1 alone. */
	public static int combined(int mcqScore, Integer codeScore, Tier tier) {
		if (tier != Tier.PRO || codeScore == null) {
			return mcqScore;
		}
		return (int) Math.round((MCQ_WEIGHT_PERCENT * mcqScore + (100 - MCQ_WEIGHT_PERCENT) * codeScore) / 100.0);
	}

	/** Coding difficulty (code runner keys easy | medium | hard) for a round-1 level. */
	public static String codeDifficulty(TestLevel level) {
		return switch (level) {
			case JUNIOR -> "easy";
			case MIDDLE -> "medium";
			case SENIOR -> "hard";
		};
	}

	/** Question levels worth studying next at this test level. */
	public static List<String> nextLevels(TestLevel level) {
		return switch (level) {
			case JUNIOR -> List.of("junior", "mid");
			case MIDDLE -> List.of("mid", "senior");
			case SENIOR -> List.of("senior");
		};
	}

	/** Vietnam Monday of the week {@code at} falls in. */
	public static LocalDate weekStart(Instant at) {
		return LocalDate.ofInstant(at, ZONE).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
	}

	/** Whether an answer at {@code at} for a question shown at {@code servedAt} is still in time. */
	public static boolean inTime(Instant servedAt, Instant at) {
		return !at.isAfter(deadline(servedAt).plus(GRACE));
	}

	public static Instant deadline(Instant servedAt) {
		return servedAt.plusSeconds(SECONDS_PER_QUESTION);
	}

	/**
	 * Up to {@link #QUESTIONS} distinct questions by {@link #PLAN}; questions in {@code seen} only when nothing unseen
	 * fits. A missing (area, level) slot takes the nearest level of the area, then the level anywhere, then anything.
	 */
	public static List<Drawn> draw(List<Candidate> pool, Set<String> seen, RandomGenerator random) {
		List<Candidate> fresh = new ArrayList<>();
		List<Candidate> old = new ArrayList<>();
		for (Candidate c : pool) {
			if (LevelTestArea.ofTopic(c.topic()).isPresent() && LEVELS.contains(c.level())) {
				(seen.contains(c.slug()) ? old : fresh).add(c);
			}
		}
		Collections.shuffle(fresh, random);
		Collections.shuffle(old, random);
		Set<String> used = new HashSet<>();
		List<Drawn> drawn = new ArrayList<>();
		for (Slot slot : PLAN) {
			List<Predicate<Candidate>> tries = new ArrayList<>();
			tries.add(c -> inArea(c, slot.area()) && c.level().equals(slot.level()));
			byDistance(slot.level()).forEach(level -> tries.add(c -> inArea(c, slot.area()) && c.level().equals(level)));
			tries.add(c -> c.level().equals(slot.level()));
			tries.add(c -> true);
			// Unseen first across every try: a fresh question of a near level beats a repeat of the exact slot.
			first(fresh, used, tries).or(() -> first(old, used, tries)).ifPresent(c -> drawn.add(drawn(c, random)));
		}
		Collections.shuffle(drawn, random);
		drawn.sort(Comparator.comparingInt(d -> LEVELS.indexOf(d.level())));
		return drawn;
	}

	private static Drawn drawn(Candidate c, RandomGenerator random) {
		List<Integer> options = new ArrayList<>(List.of(0, 1, 2, 3));
		Collections.shuffle(options, random);
		return new Drawn(c.slug(), c.topic(), LevelTestArea.ofTopic(c.topic()).orElseThrow(), c.level(), c.answer(),
				options);
	}

	/** Grades round 1 from the stored items ({@code correct} null counts as wrong). */
	public static Grade grade(List<Item> items) {
		int correct = 0;
		int earned = 0;
		int max = 0;
		Map<LevelTestArea, int[]> byArea = new EnumMap<>(LevelTestArea.class);
		for (Item item : items) {
			int weight = weight(item.level());
			boolean right = Boolean.TRUE.equals(item.correct());
			max += weight;
			int[] area = byArea.computeIfAbsent(item.area(), a -> new int[4]);
			area[1]++;
			area[3] += weight;
			if (right) {
				correct++;
				earned += weight;
				area[0]++;
				area[2] += weight;
			}
		}
		List<AreaScore> areas = byArea.entrySet()
			.stream()
			.map(e -> new AreaScore(e.getKey(), e.getValue()[0], e.getValue()[1], percent(e.getValue()[2], e.getValue()[3])))
			.toList();
		return new Grade(correct, items.size(), percent(earned, max), areas);
	}

	public static int percent(int part, int whole) {
		return whole == 0 ? 0 : (int) Math.round(100.0 * part / whole);
	}

	/** Cheating heuristics; empty = verified. */
	public static List<String> flags(List<Item> items, Signals signals, double similarity) {
		List<String> flags = new ArrayList<>();
		long fast = items.stream()
			.filter(i -> Boolean.TRUE.equals(i.correct()) && i.answerMillis() != null && i.answerMillis() < TOO_FAST_MILLIS)
			.count();
		if (fast >= TOO_FAST_COUNT) {
			flags.add("too_fast");
		}
		if (signals.focusLosses() >= FOCUS_LIMIT) {
			flags.add("focus");
		}
		if (signals.maxInsert() >= LARGE_INSERT) {
			flags.add("large_insert");
		}
		if (similarity >= SIMILARITY_LIMIT) {
			flags.add("similar");
		}
		return flags;
	}

	/**
	 * Similarity of two sources: Jaccard index of their token trigrams, after dropping comments, whitespace and case.
	 * Renaming a few variables keeps it high; it is a hint for review, not proof.
	 */
	public static double similarity(String a, String b) {
		Set<String> x = trigrams(a);
		Set<String> y = trigrams(b);
		if (x.isEmpty() || y.isEmpty()) {
			return 0;
		}
		Set<String> union = new HashSet<>(x);
		union.addAll(y);
		long both = x.stream().filter(y::contains).count();
		return (double) both / union.size();
	}

	public static double maxSimilarity(String source, Collection<String> others) {
		return others.stream().mapToDouble(o -> similarity(source, o)).max().orElse(0);
	}

	private static Set<String> trigrams(String source) {
		if (source == null) {
			return Set.of();
		}
		String code = source.replaceAll("(?s)/\\*.*?\\*/", " ").replaceAll("//[^\\n]*", " ").toLowerCase(Locale.ROOT);
		List<String> tokens = new ArrayList<>();
		java.util.regex.Matcher m = TOKEN.matcher(code);
		while (m.find()) {
			tokens.add(m.group());
		}
		Set<String> grams = new HashSet<>();
		for (int i = 0; i + 2 < tokens.size(); i++) {
			grams.add(tokens.get(i) + " " + tokens.get(i + 1) + " " + tokens.get(i + 2));
		}
		return grams;
	}

	private static boolean inArea(Candidate c, LevelTestArea area) {
		return area.topics().contains(c.topic());
	}

	private static List<String> byDistance(String level) {
		int at = LEVELS.indexOf(level);
		return LEVELS.stream()
			.filter(l -> !l.equals(level))
			.sorted(Comparator.comparingInt(l -> Math.abs(LEVELS.indexOf(l) - at)))
			.toList();
	}

	private static Optional<Candidate> first(List<Candidate> pool, Set<String> used, List<Predicate<Candidate>> tries) {
		for (Predicate<Candidate> fits : tries) {
			Optional<Candidate> pick = take(pool, used, fits);
			if (pick.isPresent()) {
				return pick;
			}
		}
		return Optional.empty();
	}

	private static Optional<Candidate> take(List<Candidate> pool, Set<String> used, Predicate<Candidate> fits) {
		for (Candidate c : pool) {
			if (!used.contains(c.slug()) && fits.test(c)) {
				used.add(c.slug());
				return Optional.of(c);
			}
		}
		return Optional.empty();
	}

}
