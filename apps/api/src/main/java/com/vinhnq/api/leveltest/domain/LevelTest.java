package com.vinhnq.api.leveltest.domain;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/** Value types of the free level test. Question levels are the content's keys: junior | mid | senior. */
public final class LevelTest {

	private LevelTest() {
	}

	/** A question the test may ask: its topic, level, the right option (0-3) and whether it is free to read. */
	public record Candidate(String slug, String topic, String level, int answer, boolean free) {
	}

	/** A drawn question, in the order it is shown. */
	public record Drawn(String slug, String topic, LevelTestArea area, String level, int answer) {
	}

	/** A stored question of an attempt; {@code pick} null = skipped, {@code correct} null until finished. */
	public record Item(int position, String slug, String topic, LevelTestArea area, String level, int answer,
			Integer pick, Boolean correct) {
	}

	/** Weighted result of one area: {@code percent} = weight of right answers / weight of all, 0-100. */
	public record AreaScore(LevelTestArea area, int correct, int total, int percent) {
	}

	private static final Comparator<AreaScore> WEAK_FIRST = Comparator.comparingInt(AreaScore::percent)
		.thenComparing(AreaScore::total, Comparator.reverseOrder())
		.thenComparing(a -> a.area().ordinal());

	/** The graded test: {@code score} is the weighted percent the level is read from. */
	public record Grade(int correct, int total, int score, TestLevel level, List<AreaScore> areas) {

		/** Areas not all right, weakest first (ties: more questions, then area order). */
		public List<AreaScore> weakToStrong() {
			return areas.stream().filter(a -> a.percent() < 100).sorted(WEAK_FIRST).toList();
		}

		/** The area to work on first; none when every answer was right. */
		public Optional<AreaScore> weakest() {
			return weakToStrong().stream().findFirst();
		}

	}

	/** One stored attempt. {@code userId} null = an unclaimed guest attempt. */
	public record Attempt(long id, String publicId, Long userId, String lang, int total, Instant startedAt,
			Instant finishedAt, Integer seconds, Integer correct, Integer score, TestLevel level, Instant claimedAt,
			Instant sharedAt, List<Item> items) {

		public boolean finished() {
			return finishedAt != null;
		}

	}

	/** A fresh attempt; {@code token} goes into the browser's httpOnly cookie and is never stored as is. */
	public record Started(Attempt attempt, String token) {
	}

	/** A question answered wrong (or skipped), for the full gap report. */
	public record Missed(String slug, String topic, LevelTestArea area, String level, String titleVi, String titleEn,
			boolean skipped) {
	}

	/** A suggested next question from a weak area. */
	public record Suggestion(String slug, String topic, LevelTestArea area, String level, String titleVi,
			String titleEn, boolean free) {
	}

	/**
	 * What the caller may see of an attempt. {@code full} = the gap report (all areas, missed questions, suggestions)
	 * is unlocked: the attempt belongs to the signed-in caller. {@code claimable} = a signed-in caller holds an
	 * unclaimed guest attempt. {@code grade} is null while the attempt is in progress.
	 */
	public record Report(Attempt attempt, Grade grade, boolean full, boolean claimable, List<Missed> missed,
			List<Suggestion> next) {
	}

	/** The public face of a finished attempt (share page): level and score only, never the questions. */
	public record Shared(String publicId, String lang, TestLevel level, int correct, int total, int score,
			Instant finishedAt) {
	}

}
