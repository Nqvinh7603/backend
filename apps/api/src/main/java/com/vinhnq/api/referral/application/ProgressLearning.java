package com.vinhnq.api.referral.application;

import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.referral.domain.Learning;
import com.vinhnq.api.referral.domain.LearningCounter;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads a member's learning from their synced progress (user_progress.data, the same document the profile stats and
 * leaderboard count): interview-question cards {@code kb-*} with their last answer time, and the day logs. Tolerant
 * like the stats parser: a malformed document counts as nothing learned.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProgressLearning {

	private final ProgressService progress;

	private final JsonMapper json;

	/** Questions and active days between {@code from} (its Vietnam day) and {@code to}. */
	Learning between(long userId, Instant from, Instant to) {
		Parsed parsed = parse(userId);
		return LearningCounter.between(parsed.questions(), parsed.days(), from, to);
	}

	/** Interview questions learned, all time. */
	int questions(long userId) {
		return parse(userId).questions().size();
	}

	private record Parsed(Map<String, Long> questions, Map<String, Integer> days) {
	}

	private Parsed parse(long userId) {
		String data = progress.load(userId).data();
		Map<String, Long> questions = new HashMap<>();
		Map<String, Integer> days = new HashMap<>();
		if (data == null || data.isBlank()) {
			return new Parsed(questions, days);
		}
		JsonNode root;
		try {
			root = json.readTree(data);
		}
		catch (JacksonException ex) {
			return new Parsed(questions, days);
		}
		for (Map.Entry<String, JsonNode> card : root.path("cards").properties()) {
			if (card.getKey().startsWith("kb-")) {
				questions.put(card.getKey(), card.getValue().path("at").asLong(0));
			}
		}
		for (Map.Entry<String, JsonNode> day : root.path("days").properties()) {
			JsonNode log = day.getValue();
			days.put(day.getKey(), log.path("cards").asInt(0) + log.path("topics").asInt(0) + log.path("code").asInt(0)
					+ log.path("interviews").asInt(0));
		}
		return new Parsed(questions, days);
	}

}
