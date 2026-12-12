package com.vinhnq.api.aiinterview.persistence;

import com.vinhnq.api.aiinterview.domain.Grade;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Maps the model's JSON reply (structured outputs, {@code GradingPrompt.schema()}) to a {@link Grade}, and a Grade to
 * and from the jsonb column. Out-of-range values are clamped and long texts cut by {@link Grade}; anything that is not
 * the expected object is {@link Optional#empty()} (the call then counts as INVALID, nothing charged to the member).
 */
public final class GradeJson {

	public static final int PASS_SCORE = 7;

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private GradeJson() {
	}

	public static Optional<Grade> parseReply(String text) {
		if (text == null || text.isBlank()) {
			return Optional.empty();
		}
		try {
			JsonNode n = JSON.readTree(text);
			if (n == null || !n.isObject() || !n.path("score").isNumber() || !n.path("verdict").isString()) {
				return Optional.empty();
			}
			// The verdict follows the score (rubric: pass from 7), so a reply where both disagree cannot mislead.
			int score = Math.clamp(n.path("score").asInt(), 0, 10);
			return Optional.of(new Grade(score, score >= PASS_SCORE, list(n.path("covered")), list(n.path("missing")),
					list(n.path("mistakes")), n.path("better_answer").asString(""), n.path("follow_up").asString("")));
		}
		catch (JacksonException e) {
			return Optional.empty();
		}
	}

	public static String write(Grade g) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("score", g.score());
		m.put("passed", g.passed());
		m.put("covered", g.covered());
		m.put("missing", g.missing());
		m.put("mistakes", g.mistakes());
		m.put("betterAnswer", g.betterAnswer());
		m.put("followUp", g.followUp());
		return JSON.writeValueAsString(m);
	}

	public static Grade read(String stored) {
		JsonNode n = JSON.readTree(stored);
		return new Grade(n.path("score").asInt(), n.path("passed").asBoolean(), list(n.path("covered")),
				list(n.path("missing")), list(n.path("mistakes")), n.path("betterAnswer").asString(""),
				n.path("followUp").asString(""));
	}

	private static List<String> list(JsonNode node) {
		List<String> out = new ArrayList<>();
		if (node != null && node.isArray()) {
			node.forEach(x -> {
				if (x.isString()) {
					out.add(x.asString());
				}
			});
		}
		return out;
	}

}
