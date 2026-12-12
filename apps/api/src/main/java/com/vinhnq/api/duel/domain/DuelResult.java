package com.vinhnq.api.duel.domain;

import java.time.Instant;
import java.util.List;

/**
 * A finished duel as stored (public: the result page and its share image). Names follow the leaderboard rule (full
 * name with a public profile, else the short name, null = show the alias); never an email.
 */
public record DuelResult(String code, String topic, String level, String reason, Integer winnerSeat, int questions,
		Instant startedAt, Instant finishedAt, List<Player> players, List<Round> rounds) {

	public record Player(int seat, Long userId, String name, String alias, int score, int correct) {
	}

	public record Pick(int seat, boolean correct, int points, Integer millis, boolean answered) {
	}

	public record Round(int position, String slug, List<Pick> picks) {
	}

	/** A member's duel record. */
	public record Stats(int played, int wins, int losses, int draws) {
	}

	/** Admin overview: duels finished today (Vietnam day), and how many of them were played to the end. */
	public record AdminStats(int today, int completedToday, int forfeitToday, int week) {
	}

	/** Display name and alias of a member, as the leaderboard shows them. */
	public record Named(long userId, String name, String alias) {
	}

}
