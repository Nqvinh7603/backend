package com.vinhnq.api.shared.domain;

import java.text.Normalizer;
import java.util.Locale;

/**
 * The short public form of a member's name on the boards when their profile is not public: given name plus the
 * initial of the family name. Vietnamese order (family first, given last): "Nguyễn Phương Duy" → "Duy N.". With two
 * or more words, the last word + the first letter of the first word + "."; one word stays as it is. A Latin-order
 * name is shortened by the same rule ("John Smith" → "Smith J."), so the result is always deterministic.
 */
public final class ShortName {

	private ShortName() {
	}

	/** @return the short form, or null for a null / blank name */
	public static String of(String fullName) {
		if (fullName == null || fullName.isBlank()) {
			return null;
		}
		String[] words = Normalizer.normalize(fullName.strip(), Normalizer.Form.NFC).split("\\s+");
		if (words.length < 2) {
			return words[0];
		}
		String first = words[0];
		String initial = first.substring(0, Character.charCount(first.codePointAt(0))).toUpperCase(Locale.ROOT);
		return words[words.length - 1] + " " + initial + ".";
	}

}
