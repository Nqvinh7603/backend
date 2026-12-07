package com.vinhnq.api.dossier.web;

import com.vinhnq.api.dossier.domain.DossierContent;
import com.vinhnq.api.dossier.domain.DossierLimits;
import com.vinhnq.api.dossier.domain.InvalidDossierException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/**
 * Checks the shape of a dossier document and computes its summary. Shape (version 1):
 *
 * <pre>
 * { "v": 1,
 *   "stack":   [{"id": "spring-boot", "ver": "3.3.4"}, {"id": "kafka"}],
 *   "story":   {"problem": "…", "mine": "…", "situation": "…", "rps": "…", …},
 *   "answers": {"spring-boot/ioc-vs-di": "ok", "messaging-kafka/consumer-group": "no"} }
 * </pre>
 *
 * Unknown top-level members are kept (the web app may add fields without a migration) and count toward the 64 KB cap.
 */
final class DossierDocuments {

	static final int VERSION = 1;

	private DossierDocuments() {
	}

	static DossierContent parse(JsonNode data, Integer pitchWords) {
		if (data == null || !data.isObject()) {
			throw new InvalidDossierException("data must be a JSON object");
		}
		JsonNode version = data.get("v");
		if (version == null || !version.isIntegralNumber() || version.asInt() != VERSION) {
			throw new InvalidDossierException("data.v must be " + VERSION);
		}
		List<String> stack = stack(data.get("stack"));
		int storyFilled = story(data.get("story"));
		int[] answers = answers(data.get("answers"));
		return new DossierContent(data.toString(), stack, storyFilled, answers[0], answers[1],
				pitchWords == null ? 0 : pitchWords);
	}

	private static List<String> stack(JsonNode node) {
		if (node == null || node.isNull()) {
			return List.of();
		}
		if (!node.isArray() || node.size() > DossierLimits.STACK_MAX) {
			throw new InvalidDossierException("data.stack must be an array of at most " + DossierLimits.STACK_MAX);
		}
		Set<String> codes = new LinkedHashSet<>();
		for (JsonNode tech : node) {
			JsonNode id = tech.get("id");
			if (!tech.isObject() || id == null || !id.isString()
					|| !DossierLimits.TECH_CODE.matcher(id.asString()).matches()) {
				throw new InvalidDossierException("data.stack[].id must be a technology code");
			}
			JsonNode ver = tech.get("ver");
			if (ver != null && !ver.isNull()
					&& (!ver.isString() || ver.asString().length() > DossierLimits.TECH_VERSION_MAX)) {
				throw new InvalidDossierException("data.stack[].ver must be a short string");
			}
			if (!codes.add(id.asString())) {
				throw new InvalidDossierException("data.stack has a duplicate: " + id.asString());
			}
		}
		return new ArrayList<>(codes);
	}

	/** @return how many of the six story fields have text */
	private static int story(JsonNode node) {
		if (node == null || node.isNull()) {
			return 0;
		}
		if (!node.isObject() || node.size() > DossierLimits.STORY_FIELDS_MAX) {
			throw new InvalidDossierException("data.story must be an object of at most " + DossierLimits.STORY_FIELDS_MAX + " texts");
		}
		for (Map.Entry<String, JsonNode> box : node.properties()) {
			JsonNode text = box.getValue();
			if (!text.isString() || text.asString().length() > DossierLimits.STORY_TEXT_MAX) {
				throw new InvalidDossierException(
						"data.story." + box.getKey() + " must be text of at most " + DossierLimits.STORY_TEXT_MAX);
			}
		}
		int filled = 0;
		for (List<String> field : DossierLimits.STORY_FIELDS) {
			if (field.stream().anyMatch(key -> node.has(key) && !node.get(key).asString().isBlank())) {
				filled++;
			}
		}
		return filled;
	}

	/** @return {ok, no} counts */
	private static int[] answers(JsonNode node) {
		int[] counts = new int[2];
		if (node == null || node.isNull()) {
			return counts;
		}
		if (!node.isObject() || node.size() > DossierLimits.ANSWERS_MAX) {
			throw new InvalidDossierException("data.answers must be an object of at most " + DossierLimits.ANSWERS_MAX);
		}
		for (Map.Entry<String, JsonNode> answer : node.properties()) {
			if (!DossierLimits.QUESTION_KEY.matcher(answer.getKey()).matches()) {
				throw new InvalidDossierException("data.answers keys must be topic/slug");
			}
			String value = answer.getValue().isString() ? answer.getValue().asString() : "";
			switch (value) {
				case "ok" -> counts[0]++;
				case "no" -> counts[1]++;
				default -> throw new InvalidDossierException("data.answers values must be \"ok\" or \"no\"");
			}
		}
		return counts;
	}

}
