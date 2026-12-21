package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/**
 * Who reads the full text of an interview question or a post: {@code FREE} everyone (questions: every member),
 * {@code PRO} Pro members, or a member spending one of today's Pro trial uses (others get the preview / teaser),
 * {@code PRO_ONLY} Pro members only, the trial never unlocks it. {@code MAX} (21/12/2026, the hardest hands-on
 * questions): Pro Max members only, plus members whose paid Pro predates Max-only questions (the pro module's
 * {@code MaxQuestions}); neither a trial nor ordinary Pro unlocks it. Missing everywhere: questions {@code PRO}, posts
 * {@code FREE} (see {@link ContentRules#effectiveAccess}).
 */
public enum Access {

	FREE("free"), PRO("pro"), PRO_ONLY("pro_only"), MAX("max");

	public static final Access DEFAULT = PRO;

	private final String key;

	Access(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	/**
	 * Whether a reader gets the full text: {@code pro} has Pro (or staff bypass), {@code maxQuestions} reads Max-only
	 * questions (Max, staff, or paid Pro from before the cutoff).
	 */
	public boolean readableBy(boolean pro, boolean maxQuestions) {
		return switch (this) {
			case FREE -> true;
			case PRO, PRO_ONLY -> pro;
			case MAX -> maxQuestions;
		};
	}

	public static Access fromKey(String key) {
		return Arrays.stream(values())
			.filter(a -> a.key.equals(key))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown access " + key + " (free, pro, pro_only or max)"));
	}

}
