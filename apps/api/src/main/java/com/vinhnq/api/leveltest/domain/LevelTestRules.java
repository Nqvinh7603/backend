package com.vinhnq.api.leveltest.domain;

import com.vinhnq.api.leveltest.domain.LevelTest.AreaScore;
import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Grade;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.random.RandomGenerator;

/**
 * Rules of the free "Java backend level test" (09/12/2026).
 * <ul>
 * <li>Draw: 15 questions by a stratified plan, two per area (three for Java core / collections), five junior, five
 * mid, five senior; shown easy first (junior, then mid, then senior), areas shuffled within a level. A missing
 * (area, level) slot takes the nearest level of the same area, then the same level of any area, then anything.</li>
 * <li>Score: right answers weighted junior 1, mid 2, senior 3; {@code score} = weight right / weight asked, 0-100. A
 * skipped question counts as wrong.</li>
 * <li>Level: Senior from {@value #SENIOR_MIN_SCORE}% (all junior and mid right still needs three of five senior),
 * Middle from {@value #MIDDLE_MIN_SCORE}% (all junior plus every mid, or a mix with senior), Junior below.</li>
 * </ul>
 */
public final class LevelTestRules {

	public static final int QUESTIONS = 15;

	/** Shown as a soft timer; nothing fails when it runs out. */
	public static final Duration DURATION = Duration.ofMinutes(15);

	public static final int SENIOR_MIN_SCORE = 75;

	public static final int MIDDLE_MIN_SCORE = 45;

	/** Attempts one address may start per rolling hour. */
	public static final int MAX_STARTS_PER_HOUR = 10;

	public static final Duration RATE_WINDOW = Duration.ofHours(1);

	/** Guest attempts nobody claimed are deleted after this. */
	public static final Duration GUEST_RETENTION = Duration.ofDays(30);

	static final List<String> LEVELS = List.of("junior", "mid", "senior");

	record Slot(LevelTestArea area, String level) {
	}

	static final List<Slot> PLAN = List.of(new Slot(LevelTestArea.JAVA, "junior"),
			new Slot(LevelTestArea.JAVA, "mid"), new Slot(LevelTestArea.JAVA, "senior"),
			new Slot(LevelTestArea.CONCURRENCY, "junior"), new Slot(LevelTestArea.CONCURRENCY, "mid"),
			new Slot(LevelTestArea.JVM, "mid"), new Slot(LevelTestArea.JVM, "senior"),
			new Slot(LevelTestArea.DATABASE, "junior"), new Slot(LevelTestArea.DATABASE, "senior"),
			new Slot(LevelTestArea.SPRING, "junior"), new Slot(LevelTestArea.SPRING, "mid"),
			new Slot(LevelTestArea.MESSAGING, "junior"), new Slot(LevelTestArea.MESSAGING, "senior"),
			new Slot(LevelTestArea.SYSTEM_DESIGN, "mid"), new Slot(LevelTestArea.SYSTEM_DESIGN, "senior"));

	private LevelTestRules() {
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

	/** Question levels worth studying next at this test level. */
	public static List<String> nextLevels(TestLevel level) {
		return switch (level) {
			case JUNIOR -> List.of("junior", "mid");
			case MIDDLE -> List.of("mid", "senior");
			case SENIOR -> List.of("senior");
		};
	}

	/**
	 * Up to {@link #QUESTIONS} distinct questions of the pool by {@link #PLAN}; fewer only when the pool (questions in
	 * the seven areas) is smaller. Empty pool = empty list.
	 */
	public static List<Drawn> draw(List<Candidate> pool, RandomGenerator random) {
		List<Candidate> shuffled = new ArrayList<>(
				pool.stream().filter(c -> LevelTestArea.ofTopic(c.topic()).isPresent() && LEVELS.contains(c.level())).toList());
		Collections.shuffle(shuffled, random);
		Set<String> used = new HashSet<>();
		List<Drawn> drawn = new ArrayList<>();
		for (Slot slot : PLAN) {
			Optional<Candidate> pick = take(shuffled, used, c -> inArea(c, slot.area()) && c.level().equals(slot.level()));
			for (String level : byDistance(slot.level())) {
				if (pick.isPresent()) {
					break;
				}
				pick = take(shuffled, used, c -> inArea(c, slot.area()) && c.level().equals(level));
			}
			if (pick.isEmpty()) {
				pick = take(shuffled, used, c -> c.level().equals(slot.level()));
			}
			if (pick.isEmpty()) {
				pick = take(shuffled, used, c -> true);
			}
			pick.ifPresent(c -> drawn.add(new Drawn(c.slug(), c.topic(), LevelTestArea.ofTopic(c.topic()).orElseThrow(),
					c.level(), c.answer())));
		}
		// Easy first; the shuffle keeps areas mixed within one level.
		Collections.shuffle(drawn, random);
		drawn.sort(Comparator.comparingInt(d -> LEVELS.indexOf(d.level())));
		return drawn;
	}

	/** Grades the items (their {@code correct} flags must be set). */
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
		int score = percent(earned, max);
		List<AreaScore> areas = byArea.entrySet()
			.stream()
			.map(e -> new AreaScore(e.getKey(), e.getValue()[0], e.getValue()[1], percent(e.getValue()[2], e.getValue()[3])))
			.toList();
		return new Grade(correct, items.size(), score, levelOf(score), areas);
	}

	private static int percent(int part, int whole) {
		return whole == 0 ? 0 : (int) Math.round(100.0 * part / whole);
	}

	private static boolean inArea(Candidate c, LevelTestArea area) {
		return area.topics().contains(c.topic());
	}

	/** The other levels, nearest first (mid before senior for junior). */
	private static List<String> byDistance(String level) {
		int at = LEVELS.indexOf(level);
		return LEVELS.stream()
			.filter(l -> !l.equals(level))
			.sorted(Comparator.comparingInt(l -> Math.abs(LEVELS.indexOf(l) - at)))
			.toList();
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
