package com.vinhnq.api.challenge.domain;

import java.time.Instant;
import java.time.LocalDate;

/** Value types of the daily challenge (one file: they are small and only make sense together). */
public final class Challenge {

	private Challenge() {
	}

	/**
	 * Today's challenge as everyone sees it. {@code item}: question slug (quiz) or exercise slug (code); {@code topic}:
	 * the question's topic (the web loads that topic's public quiz file), null for code. {@code endsAt}: Vietnam
	 * midnight, when the next one opens.
	 */
	public record Today(LocalDate day, ChallengeKind kind, String item, String topic, String titleVi, String titleEn,
			boolean easy, ChallengeKind tomorrowKind, Instant endsAt) {
	}

	/**
	 * One member's side of today's challenge. {@code done}: attempted today; {@code correct}: done correctly;
	 * {@code streak}: consecutive days done; {@code week}: this week's score and rank.
	 */
	public record Status(LocalDate day, boolean done, boolean correct, boolean firstCorrect, int streak,
			Standing week) {
	}

	/**
	 * A member's place in this week's ranking. {@code rank}: 1 + listed members ahead (null with no point yet);
	 * {@code listed}: the member did not hide from the boards, so they show on it (full or short name, same rule
	 * as the learning leaderboard); {@code alias}: their keyed alias, to mark their own row.
	 */
	public record Standing(Integer rank, double score, int days, boolean listed, String alias) {
	}

	/**
	 * A public row of the weekly ranking: a public profile shows username, full name and picture; anyone else the
	 * short name ({@link com.vinhnq.api.shared.domain.ShortName}) and picture; the keyed {@code alias} always. Never an
	 * id or email.
	 */
	public record RankingRow(int rank, String username, String name, String avatarUrl, String alias, double score,
			int days) {
	}

	/** Admin view of one day: the stored challenge and how many members did it (correctly). */
	public record Day(LocalDate day, ChallengeKind kind, String item, long done, long correct) {
	}

	/** What a completion changed: {@code recorded} false when nothing was written (impersonation, wrong kind). */
	public record Outcome(boolean recorded, Status status) {
	}

}
