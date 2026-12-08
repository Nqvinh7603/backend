package com.vinhnq.api.pro.application;

import com.vinhnq.api.progress.application.ProgressService;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Interview questions a member learned, read from their synced progress (user_progress.data, the document the browser
 * syncs after every graded card): {@code cards} keys {@code kb-*}, each with {@code at} = last answer time (epoch ms,
 * the browser's clock). Tolerant like the stats parser: a malformed document counts as nothing learned.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class GiftCards {

	/** Browser clocks run a little behind: a card answered up to this long "before" the redemption still counts. */
	static final Duration CLOCK_SLACK = Duration.ofHours(1);

	private final ProgressService progress;

	private final JsonMapper json;

	/** Interview-question cards the member has now (the snapshot taken at redemption). */
	Set<String> snapshot(long userId) {
		Set<String> keys = new LinkedHashSet<>();
		for (Map.Entry<String, JsonNode> card : cards(userId).properties()) {
			if (card.getKey().startsWith("kb-")) {
				keys.add(card.getKey());
			}
		}
		return keys;
	}

	/**
	 * New questions learned since {@code since}: cards not in {@code baseline} whose last answer is not older than
	 * {@code since} (minus {@link #CLOCK_SLACK}; a card without a time counts). Re-grading a question learned before the
	 * redemption never counts.
	 */
	int learnedSince(long userId, Set<String> baseline, Instant since) {
		long from = since.minus(CLOCK_SLACK).toEpochMilli();
		int learned = 0;
		for (Map.Entry<String, JsonNode> card : cards(userId).properties()) {
			String key = card.getKey();
			if (!key.startsWith("kb-") || baseline.contains(key)) {
				continue;
			}
			JsonNode at = card.getValue().path("at");
			if (!at.isNumber() || at.asLong() >= from) {
				learned++;
			}
		}
		return learned;
	}

	private JsonNode cards(long userId) {
		String data = progress.load(userId).data();
		if (data == null || data.isBlank()) {
			return json.createObjectNode();
		}
		try {
			JsonNode cards = json.readTree(data).path("cards");
			return cards.isObject() ? cards : json.createObjectNode();
		}
		catch (JacksonException ex) {
			return json.createObjectNode();
		}
	}

}
