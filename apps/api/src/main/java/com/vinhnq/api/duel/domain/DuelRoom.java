package com.vinhnq.api.duel.domain;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The whole state of one live duel, stored as one JSON document (Redis hash field, or memory) and changed only through
 * {@link DuelRules} with compare-and-set on {@link #version}. Holds the right answers: it never leaves the server as
 * is ({@link DuelView} is what players get). Times are epoch milliseconds of the server clock.
 */
public class DuelRoom {

	public static final int HOST = 0;

	public static final int GUEST = 1;

	public String code;

	/** Bumped on every write; the store refuses a write whose version is stale. */
	public long version;

	public DuelPhase phase;

	/** Topic (interview group key) or null = any topic. */
	public String topic;

	/** junior | mid | senior, or null = any level. */
	public String level;

	public long createdAt;

	/** Hard cap: the room is cancelled (if not over) and dropped at this time. */
	public long expiresAt;

	/** End of the current phase (waiting deadline, countdown, question timer, reveal pause). */
	public long phaseEndsAt;

	public long startedAt;

	/** When the current question was shown (answer time is measured from here, on the server). */
	public long questionShownAt;

	public int index;

	/** How many questions have been shown so far. */
	public int shown;

	public List<Slot> questions = new ArrayList<>();

	public Seat host;

	public Seat guest;

	/** A rematch room: only this member may join. */
	public Long reservedFor;

	/** {@link #HOST} / {@link #GUEST}; null = draw (or not finished). */
	public Integer winnerSeat;

	/** COMPLETED | FORFEIT | EXPIRED | ABANDONED. */
	public String reason;

	public long finishedAt;

	/** The rematch room, once a player asked for one. */
	public String nextCode;

	public Integer rematchSeat;

	public static class Seat {

		public long id;

		/** Display name as on the leaderboard (null = no name, show the alias). */
		public String name;

		public String alias;

		/** By question index. */
		public Map<Integer, Answer> answers = new HashMap<>();

		/** Set while the player has no open connection during a game. */
		public Long goneSince;

		public Seat() {
		}

		public Seat(long id, String name, String alias) {
			this.id = id;
			this.name = name;
			this.alias = alias;
		}

		public int score() {
			return answers.values().stream().mapToInt(Answer::points).sum();
		}

		public int correctCount() {
			return (int) answers.values().stream().filter(Answer::correct).count();
		}

	}

	/**
	 * One question: slug, topic, the right option (original index 0-3) and the shuffled order the options are shown in
	 * ({@code order.get(shown)} = original index). Same order for both players.
	 */
	public static class Slot {

		public String slug;

		public String topic;

		public int answer;

		public List<Integer> order = new ArrayList<>();

		public Slot() {
		}

		public Slot(String slug, String topic, int answer, List<Integer> order) {
			this.slug = slug;
			this.topic = topic;
			this.answer = answer;
			this.order = new ArrayList<>(order);
		}

		/** The shown position of the right option. */
		public int shownAnswer() {
			return order.indexOf(answer);
		}

	}

	/** pick: original option index, null = no answer in time; millis since the question was shown. */
	public record Answer(Integer pick, long millis, boolean correct, int points) {
	}

	public Seat seatOf(long userId) {
		if (host != null && host.id == userId) {
			return host;
		}
		if (guest != null && guest.id == userId) {
			return guest;
		}
		return null;
	}

	public Integer seatIndexOf(long userId) {
		if (host != null && host.id == userId) {
			return HOST;
		}
		if (guest != null && guest.id == userId) {
			return GUEST;
		}
		return null;
	}

	public Seat seat(int index) {
		return index == HOST ? host : guest;
	}

	public boolean isPlayer(long userId) {
		return seatOf(userId) != null;
	}

	/**
	 * Whether the answer of question {@code i} may be shown: its reveal started, or the game is over and it was shown
	 * (a question never shown stays secret).
	 */
	public boolean revealed(int i) {
		if (phase.over()) {
			return i < shown;
		}
		return i < index || (i == index && phase == DuelPhase.REVEAL);
	}

}
