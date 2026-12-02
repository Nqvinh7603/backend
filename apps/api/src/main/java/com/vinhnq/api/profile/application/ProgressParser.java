package com.vinhnq.api.profile.application;

import com.vinhnq.api.profile.domain.ProgressSnapshot;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads the parts of a Store document the stats need. Tolerant: unknown or malformed fields are skipped, never
 * fail the job (the document is written by browsers, old site versions included).
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProgressParser {

	/** Same threshold as the web (features/me/overview.ts READ_PERCENT). */
	static final int READ_PERCENT = 90;

	private final JsonMapper json;

	ProgressSnapshot parse(String data) {
		if (data == null || data.isBlank()) {
			return ProgressSnapshot.EMPTY;
		}
		JsonNode root;
		try {
			root = json.readTree(data);
		}
		catch (JacksonException ex) {
			return ProgressSnapshot.EMPTY;
		}
		Map<String, Integer> days = new HashMap<>();
		for (Map.Entry<String, JsonNode> day : root.path("days").properties()) {
			JsonNode log = day.getValue();
			int count = log.path("cards").asInt(0) + log.path("topics").asInt(0) + log.path("code").asInt(0)
					+ log.path("interviews").asInt(0);
			days.put(day.getKey(), count);
		}
		Map<String, Long> questions = new HashMap<>();
		int vocab = 0;
		for (Map.Entry<String, JsonNode> card : root.path("cards").properties()) {
			if (card.getKey().startsWith("kb-")) {
				questions.put(card.getKey(), card.getValue().path("at").asLong(0));
			}
			else if (card.getKey().startsWith("vocab-")) {
				vocab++;
			}
		}
		Set<String> posts = new HashSet<>();
		for (Map.Entry<String, JsonNode> learned : root.path("learned").properties()) {
			if (learned.getValue().asLong(0) > 0) {
				posts.add(learned.getKey());
			}
		}
		for (Map.Entry<String, JsonNode> reading : root.path("reading").properties()) {
			if (reading.getValue().path("percent").asInt(0) >= READ_PERCENT) {
				posts.add(reading.getKey());
			}
		}
		posts.removeIf(slug -> !slug.matches("^[a-z0-9][a-z0-9/_-]{0,199}$"));
		return new ProgressSnapshot(days, questions, vocab, posts);
	}

}
