package com.vinhnq.api.content.domain;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns a free-text question into the words of a Postgres {@code to_tsquery('simple', …)} OR-query. Only letters and
 * digits survive (so the query string can never carry tsquery operators), common question words are dropped, at most
 * {@link #MAX_WORDS} words are kept.
 */
public final class SearchTerms {

	public static final int MAX_WORDS = 16;

	private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");

	private static final Set<String> STOP = Set.of(
			// vi
			"là", "gì", "của", "và", "các", "những", "một", "cho", "có", "không", "khi", "thì", "nào", "sao", "tại", "vì",
			"được", "với", "trong", "này", "đó", "nó", "em", "anh", "mình", "bạn", "tôi", "thế", "như", "để", "về", "hay",
			"hãy", "giải", "thích", "nghĩa", "cách", "làm", "ra", "ở", "từ", "đến", "bị", "hỏi", "otto", "ơi", "nhé", "ạ",
			// en
			"the", "a", "an", "is", "are", "was", "what", "why", "how", "when", "which", "who", "do", "does", "did", "of",
			"to", "in", "on", "for", "and", "or", "with", "it", "this", "that", "be", "can", "you", "me", "my", "i",
			"explain", "please", "difference", "between", "vs");

	private SearchTerms() {
	}

	/** Lower-cased distinct words, in order of appearance. */
	public static List<String> words(String text) {
		Set<String> out = new LinkedHashSet<>();
		if (text != null) {
			Matcher m = WORD.matcher(text.toLowerCase(Locale.ROOT));
			while (m.find() && out.size() < MAX_WORDS) {
				String w = m.group();
				if (w.length() >= 2 && w.length() <= 40 && !STOP.contains(w)) {
					out.add(w);
				}
			}
		}
		return List.copyOf(out);
	}

	/** {@code w1 | w2 | …} or empty when nothing searchable is left. */
	public static String orQuery(String text) {
		return String.join(" | ", words(text));
	}

}
