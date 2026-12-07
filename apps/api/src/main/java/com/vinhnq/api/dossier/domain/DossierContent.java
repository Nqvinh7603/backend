package com.vinhnq.api.dossier.domain;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * A validated dossier document ready to store, with the summary the list page reads instead of the JSON.
 *
 * @param json the {@code data} document as JSON text
 * @param stack technology codes in the member's order
 * @param storyFilled how many of the six story fields have text (0..6)
 * @param answeredOk questions marked "Trả lời được"
 * @param answeredNo questions marked "Chưa"
 * @param pitchWords words of the assembled pitch (computed by the browser, clamped)
 */
public record DossierContent(String json, List<String> stack, int storyFilled, int answeredOk, int answeredNo,
		int pitchWords) {

	public DossierContent {
		if (json == null || json.isBlank()) {
			throw new InvalidDossierException("data is required");
		}
		if (json.getBytes(StandardCharsets.UTF_8).length > DossierLimits.MAX_BYTES) {
			throw new DossierTooLargeException();
		}
		stack = List.copyOf(stack);
		pitchWords = Math.clamp(pitchWords, 0, DossierLimits.PITCH_WORDS_MAX);
	}

}
