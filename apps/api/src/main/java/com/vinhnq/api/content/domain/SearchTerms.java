package com.vinhnq.api.content.domain;

import java.text.Normalizer;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns a free-text question into the words of a Postgres {@code to_tsquery('simple', …)} OR-query. Only letters and
 * digits survive (so the query string can never carry tsquery operators; {@code @Transactional} becomes
 * {@code transactional}, CamelCase stays one word), common question words are dropped (accented or typed without
 * accents), a few everyday phrasings add the term the content uses ("gọi trong cùng class" → self-invocation), at most
 * {@link #MAX_WORDS} words are kept. Accents stay: the database strips them on both sides ({@code f_unaccent}, V71).
 */
public final class SearchTerms {

	public static final int MAX_WORDS = 16;

	private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");

	private static final Pattern MARKS = Pattern.compile("\\p{M}+");

	private static final Set<String> STOP = Set.of(
			// vi
			"là", "gì", "của", "và", "các", "những", "một", "cho", "có", "không", "khi", "thì", "nào", "sao", "tại", "vì",
			"được", "với", "trong", "này", "đó", "nó", "em", "anh", "mình", "bạn", "tôi", "thế", "như", "để", "về", "hay",
			"hãy", "giải", "thích", "nghĩa", "cách", "làm", "ra", "ở", "từ", "đến", "bị", "hỏi", "otto", "ơi", "nhé", "ạ",
			"gọi", "cùng", "chạy", "lại", "mà", "nên", "cần", "dùng", "sử", "dụng", "hoạt", "động", "ăn",
			// en
			"the", "a", "an", "is", "are", "was", "what", "why", "how", "when", "which", "who", "do", "does", "did", "of",
			"to", "in", "on", "for", "and", "or", "with", "it", "this", "that", "be", "can", "you", "me", "my", "i",
			"explain", "please", "difference", "between", "vs", "not", "work", "works", "working",
			"same", "use", "using", "doesn", "don", "isn", "t");

	/**
	 * Stop words typed without accents ("sao khong chay"). Only matched against plain ASCII words, so an accented word
	 * such as "đồng" (→ "dong") is never dropped by its accent-free twin.
	 */
	private static final Set<String> STOP_PLAIN = Set.of("la", "gi", "cua", "va", "cac", "nhung", "mot", "khong",
			"khi", "thi", "nao", "sao", "tai", "duoc", "voi", "trong", "nay", "the", "nhu", "hay", "giai", "thich",
			"nghia", "cach", "lam", "hoi", "oi", "nhe", "goi", "cung", "chay", "lai", "nen", "can");

	/** Everyday phrasing (matched accent-free) → the term the reference answers use. */
	private static final Map<Pattern, List<String>> PHRASES = Map.of(
			Pattern.compile("\\b(cung (mot )?class|same class|noi bo class|self[ -]?call|internal call|this\\.\\w+\\()"),
			List.of("self", "invocation"));

	private SearchTerms() {
	}

	/** Lower-cased distinct words, in order of appearance, then the terms added by {@link #PHRASES}. */
	public static List<String> words(String text) {
		Set<String> out = new LinkedHashSet<>();
		if (text != null) {
			String lower = text.toLowerCase(Locale.ROOT);
			Matcher m = WORD.matcher(lower);
			while (m.find() && out.size() < MAX_WORDS) {
				String w = m.group();
				if (w.length() >= 2 && w.length() <= 40 && !stop(w)) {
					out.add(w);
				}
			}
			String plain = plain(lower);
			PHRASES.forEach((phrase, terms) -> {
				if (phrase.matcher(plain).find()) {
					terms.stream().filter(t -> out.size() < MAX_WORDS).forEach(out::add);
				}
			});
		}
		return List.copyOf(out);
	}

	/** {@code w1 | w2 | …} or empty when nothing searchable is left. */
	public static String orQuery(String text) {
		return String.join(" | ", words(text));
	}

	/** Accents stripped ({@code đ} → {@code d}), as Postgres unaccent does for Vietnamese. */
	static String plain(String s) {
		return MARKS.matcher(Normalizer.normalize(s, Normalizer.Form.NFD)).replaceAll("").replace('đ', 'd')
			.replace('Đ', 'D');
	}

	private static boolean stop(String w) {
		return STOP.contains(w) || (w.chars().allMatch(c -> c < 128) && STOP_PLAIN.contains(w));
	}

}
