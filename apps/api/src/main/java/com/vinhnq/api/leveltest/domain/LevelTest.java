package com.vinhnq.api.leveltest.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Value types of the level test. Question levels are the content's keys: junior | mid | senior. */
public final class LevelTest {

	private LevelTest() {
	}

	/** The member's tier when an attempt starts (Max counts as Pro; only its limit differs, see {@link LevelTestRules}). */
	public enum Tier {

		FREE("free"), PRO("pro");

		private final String key;

		Tier(String key) {
			this.key = key;
		}

		public String key() {
			return key;
		}

		public static Tier fromKey(String key) {
			return "pro".equals(key) ? PRO : FREE;
		}

	}

	public enum Status {

		MCQ("mcq"), CODING("coding"), DONE("done");

		private final String key;

		Status(String key) {
			this.key = key;
		}

		public String key() {
			return key;
		}

		public static Status fromKey(String key) {
			return switch (key) {
				case "coding" -> CODING;
				case "done" -> DONE;
				default -> MCQ;
			};
		}

	}

	/** A question the test may ask: its topic, level, the right option (0-3). */
	public record Candidate(String slug, String topic, String level, int answer) {
	}

	/** A drawn question in the order shown; {@code options}[k] = the original option shown at position k. */
	public record Drawn(String slug, String topic, LevelTestArea area, String level, int answer, List<Integer> options) {

		public Drawn {
			options = List.copyOf(options);
		}

	}

	/** A stored question; {@code pick} is the original option chosen (null = skipped or timed out). */
	public record Item(int position, String slug, String topic, LevelTestArea area, String level, int answer,
			List<Integer> options, Instant servedAt, Instant answeredAt, Integer pick, Boolean correct,
			boolean timedOut) {

		public Item {
			options = List.copyOf(options);
		}

		public boolean answered() {
			return answeredAt != null;
		}

		/** Milliseconds from showing to answering; null when not answered. */
		public Long answerMillis() {
			return servedAt == null || answeredAt == null ? null : answeredAt.toEpochMilli() - servedAt.toEpochMilli();
		}

	}

	/** Anti-cheat signals the exam page reports (counts only grow); {@code maxInsert} = largest single edit, chars. */
	public record Signals(int focusLosses, int fullscreenExits, int pasteAttempts, int maxInsert) {

		public static final Signals NONE = new Signals(0, 0, 0, 0);

		public Signals max(Signals other) {
			return new Signals(Math.max(focusLosses, other.focusLosses), Math.max(fullscreenExits, other.fullscreenExits),
					Math.max(pasteAttempts, other.pasteAttempts), Math.max(maxInsert, other.maxInsert));
		}

	}

	/** Weighted result of one area: {@code percent} = weight of right answers / weight of all, 0-100. */
	public record AreaScore(LevelTestArea area, int correct, int total, int percent) {
	}

	private static final Comparator<AreaScore> WEAK_FIRST = Comparator.comparingInt(AreaScore::percent)
		.thenComparing(AreaScore::total, Comparator.reverseOrder())
		.thenComparing(a -> a.area().ordinal());

	/** Round 1 graded: {@code score} is the weighted percent. */
	public record Grade(int correct, int total, int score, List<AreaScore> areas) {

		/** Areas not all right, weakest first (ties: more questions, then area order). */
		public List<AreaScore> weakToStrong() {
			return areas.stream().filter(a -> a.percent() < 100).sorted(WEAK_FIRST).toList();
		}

		public Optional<AreaScore> weakest() {
			return weakToStrong().stream().findFirst();
		}

	}

	/** One stored attempt. */
	public record Attempt(long id, String publicId, long userId, String lang, Tier tier, Status status, int total,
			Instant startedAt, Instant mcqFinishedAt, Integer mcqCorrect, Integer mcqScore, String codeProblem,
			Instant codeStartedAt, List<UUID> codeJobs, String codeSource, Integer codePassed, Integer codeTotal,
			Integer codeScore, Instant finishedAt, Integer seconds, Integer score, TestLevel level, boolean verified,
			List<String> flags, Signals signals, LocalDate weekStart, Instant sharedAt, List<Item> items) {

		public Attempt {
			codeJobs = List.copyOf(codeJobs);
			flags = List.copyOf(flags);
			items = List.copyOf(items);
		}

		public boolean finished() {
			return status == Status.DONE;
		}

		/** The question being answered now (round 1), if any. */
		public Optional<Item> current() {
			return status == Status.MCQ ? items.stream().filter(i -> !i.answered()).findFirst() : Optional.empty();
		}

	}

	/** Can this member start now: tier, the next allowed start when not, and the attempt still open, if any. */
	/** {@code max}: Max is active (attempts run as Pro, more often); {@code maxVisible}: the member may see Max. */
	public record Eligibility(Tier tier, boolean canStart, Instant nextStartAt, String openAttempt, boolean bypass,
			boolean max, boolean maxVisible) {
	}

	/** A question answered wrong (or skipped / timed out), for the full report. */
	public record Missed(int position, String slug, String topic, LevelTestArea area, String level, int answer,
			Integer pick, boolean timedOut, List<Integer> options) {
	}

	/** A suggested next question from a weak area. */
	public record Suggestion(String slug, String topic, LevelTestArea area, String level, String titleVi,
			String titleEn, boolean free) {
	}

	/** What the owner sees of a finished attempt; {@code full} only for a Pro attempt. */
	public record Report(Attempt attempt, Grade grade, boolean full, List<Missed> missed, List<Suggestion> next,
			Integer weeklyRank) {
	}

	/** The public face of a finished attempt: level, score, verified mark and weekly rank, never the questions. */
	public record Shared(String publicId, String lang, TestLevel level, int score, int mcqCorrect, int total,
			Integer codeScore, boolean verified, Integer weeklyRank, Instant finishedAt) {
	}

	/** One row of the weekly board. */
	public record BoardRow(int rank, long userId, String username, String name, String avatarUrl, String alias,
			String publicId, int score, TestLevel level, int seconds) {
	}

	/** A weekly prize (top 3). */
	public record Prize(long id, LocalDate weekStart, int rank, long attemptId, String publicId, long userId,
			String email, String name, int score, Long entitlementId, Instant grantedAt, Instant revokedAt,
			String revokeReason) {
	}

	/** One attempt in the admin list. */
	public record AdminRow(long id, String publicId, long userId, String email, String tier, String status,
			Integer score, TestLevel level, boolean verified, List<String> flags, Signals signals, Instant startedAt,
			Instant finishedAt, Integer seconds) {
	}

	/** One point of a member's level history. */
	public record HistoryPoint(String publicId, Instant finishedAt, TestLevel level, int score, boolean verified,
			Tier tier) {
	}

}
