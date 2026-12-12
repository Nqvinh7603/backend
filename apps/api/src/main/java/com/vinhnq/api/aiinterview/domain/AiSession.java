package com.vinhnq.api.aiinterview.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** One mock interview of a member, with its questions in order. */
public record AiSession(long id, UUID publicId, long userId, String lang, String level, String topic, AiTier tier,
		Instant createdAt, Instant finishedAt, List<Item> items) {

	/**
	 * One question: {@code grade} null until answered; {@code followAnswer} / {@code followGrade} null until the
	 * member answered the follow-up (once).
	 */
	public record Item(int position, String slug, String topic, String title, String answer, Grade grade,
			String followAnswer, Grade followGrade, Instant answeredAt) {

		public boolean answered() {
			return grade != null;
		}

	}

	public Item item(int position) {
		return items.stream().filter(i -> i.position() == position).findFirst().orElse(null);
	}

	public boolean finished() {
		return finishedAt != null;
	}

	/** Average score of the graded answers (0 when none). */
	public double average() {
		return items.stream().filter(Item::answered).mapToInt(i -> i.grade().score()).average().orElse(0);
	}

}
