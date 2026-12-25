package com.vinhnq.api.aiinterview.domain;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Whether a chat message swears. A second hit locks the account, so only words with no innocent reading count: accents
 * must be as typed ("lon", "cac" and "du" are ordinary words), and short forms that are also technical terms are left
 * out ("dm", "cc", "vl", "dcm"). Asking how to filter such words, or about Varnish's VCL, is not swearing.
 */
public final class Profanity {

	private static final Pattern WORDS = Pattern.compile("(?U)\\b(địt|đụ|lồn|cặc|buồi|đéo|đm|đmm|đcm|đkm|đcmm|vcl|vkl|clgt"
			+ "|con đĩ|đồ đĩ|đĩ mẹ|óc chó|chó đẻ|đồ chó|thằng chó|mẹ mày|má mày"
			+ "|dit me|dit con me|dit bo|du ma|djt|dkm|vai lon|oc cho"
			+ "|fuck|fucks|fucked|fucker|fucking|motherfucker|motherfucking|bitch|asshole|shit|bullshit)\\b");

	private static final Pattern ABOUT_WORDS = Pattern.compile("(?U)\\b(lọc từ|từ tục|từ cấm|từ bậy|chửi thề|chửi tục|regex|profanity"
			+ "|censor|filter|varnish|fastly|delphi)\\b");

	/** "địttt", "fuckkkk": a letter repeated three times or more counts once. */
	private static final Pattern STRETCHED = Pattern.compile("(\\p{L})\\1{2,}");

	private Profanity() {
	}

	public static boolean in(String text) {
		if (text == null || text.isBlank()) {
			return false;
		}
		String plain = STRETCHED.matcher(Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT))
			.replaceAll("$1");
		return WORDS.matcher(plain).find() && !ABOUT_WORDS.matcher(plain).find();
	}

}
