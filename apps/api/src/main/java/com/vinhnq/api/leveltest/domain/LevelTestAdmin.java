package com.vinhnq.api.leveltest.domain;

import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

/**
 * What the owner reads about the level test in the admin area (11/12/2026): summary numbers of a date range, round-1
 * results per interview topic, the attempts list with filters and one attempt in full. Levels and tiers are the stored
 * keys (junior | middle | senior, free | pro; Max attempts run as pro).
 */
public final class LevelTestAdmin {

	private LevelTestAdmin() {
	}

	/** Attempts started in [from, to) (null = open end); Vietnam days are turned into instants by the caller. */
	public record Range(Instant from, Instant to) {

		public static final Range ALL = new Range(null, null);

	}

	/** Filters of the attempts list; null = any. {@code query} matches the member's email or name (contains). */
	public record Filter(Range range, String level, Boolean verified, Boolean flagged, String tier, String status,
			String query) {

		public Filter {
			range = range == null ? Range.ALL : range;
			query = query == null || query.isBlank() ? null : query.strip().toLowerCase(Locale.ROOT);
		}

	}

	/**
	 * Numbers of attempts started in a range. {@code averageScore}: combined score of finished attempts (null when
	 * none). Round 2: attempts that reached the coding problem, how many passed every test, their average code score.
	 * Conversion: members whose first finished attempt (ever) is in the range, and how many of them got a confirmed
	 * Pro / Max order within {@value #CONVERSION_DAYS} days after it.
	 */
	public record Summary(LocalDate from, LocalDate to, long started, long finished, int finishRate, long members,
			Double averageScore, Levels levels, Code code, Conversion conversion) {
	}

	public static final int CONVERSION_DAYS = 7;

	public record Levels(long junior, long middle, long senior) {
	}

	public record Code(long attempts, long submitted, long allPassed, int passRate, Double averageScore) {
	}

	public record Conversion(long firstFinishers, long buyers, int rate) {
	}

	/**
	 * Round-1 answers of one interview topic in the range: shown questions that were answered or timed out (an open
	 * question does not count yet), right ones, percent right, average answer time of the answered ones.
	 */
	public record TopicStat(String topic, String area, long answers, long correct, int percent, Long averageMillis) {
	}

	/** One row of the attempts list. {@code tier} is the member's tier when the attempt started. */
	public record Row(long id, String publicId, long userId, String email, String name, String tier, String status,
			Instant startedAt, Instant mcqFinishedAt, Instant finishedAt, Integer seconds, int total, Integer mcqCorrect,
			Integer mcqScore, String mcqLevel, Integer score, String level, String codeProblem, Integer codePassed,
			Integer codeTotal, Integer codeScore, boolean verified, List<String> flags, Signals signals) {

		public Row {
			flags = List.copyOf(flags);
		}

	}

	/** A page of the attempts list: {@code next} is the keyset cursor (last id), {@code total} the filtered count. */
	public record Page(List<Row> items, String next, long total) {
	}

	/**
	 * One question of an attempt. {@code answer} / {@code pick} are original option positions; {@code options} is the
	 * shown order (options[k] = original position shown at k). {@code millis}: shown to answered (null = not answered).
	 */
	public record Question(int position, String slug, String topic, String area, String level, int answer,
			Integer pick, List<Integer> options, Boolean correct, boolean timedOut, Instant servedAt,
			Instant answeredAt, Long millis) {

		public Question {
			options = List.copyOf(options);
		}

	}

	/** Round-1 result of one topic inside an attempt. */
	public record TopicScore(String topic, String area, int correct, int total, int percent) {
	}

	/** Round 2: the problem, the best submission's tests, the last saved source and how many submissions were run. */
	public record CodeRound(String problem, Instant startedAt, Integer passed, Integer total, Integer score,
			int submissions, String source) {
	}

	/** A dated step of the attempt (started, round 1 done, code started, finished, shared). */
	public record Moment(String kind, Instant at) {
	}

	/** A weekly prize this attempt won. */
	public record PrizeWon(long id, LocalDate weekStart, int rank, Instant revokedAt, String revokeReason) {
	}

	/** One attempt in full for the owner (audited). */
	public record Detail(Row attempt, String lang, List<TopicScore> topics, List<Question> questions, CodeRound code,
			List<Moment> timeline, List<PrizeWon> prizes) {

		public Detail {
			topics = List.copyOf(topics);
			questions = List.copyOf(questions);
			timeline = List.copyOf(timeline);
			prizes = List.copyOf(prizes);
		}

	}

}
