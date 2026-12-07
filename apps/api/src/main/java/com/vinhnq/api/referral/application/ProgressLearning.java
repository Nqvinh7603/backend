package com.vinhnq.api.referral.application;

import com.vinhnq.api.progress.application.ProgressService;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Interview questions a referrer learned, read from their synced progress (user_progress.data, the same document the
 * profile stats and leaderboard count): interview-question cards {@code kb-*}. Only the referrer's own eligibility
 * reads it; the friend's activation is counted from server-recorded events ({@code ReferralRepository#serverLearning}).
 * Tolerant like the stats parser: a malformed document counts as nothing learned.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProgressLearning {

	private final ProgressService progress;

	private final JsonMapper json;

	/** Interview questions learned, all time. */
	int questions(long userId) {
		String data = progress.load(userId).data();
		if (data == null || data.isBlank()) {
			return 0;
		}
		JsonNode root;
		try {
			root = json.readTree(data);
		}
		catch (JacksonException ex) {
			return 0;
		}
		int questions = 0;
		for (Map.Entry<String, JsonNode> card : root.path("cards").properties()) {
			if (card.getKey().startsWith("kb-")) {
				questions++;
			}
		}
		return questions;
	}

}
