package com.vinhnq.api.resultshare.domain;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A public result card (/s/&lt;id&gt;): a snapshot of one AI-graded answer or one level test result. Holds only what the
 * page shows: never the member's answer, email or user id. {@code displayName} is null unless the member opted in
 * (the page then says "Một bạn dev"). Exactly one of {@code aiGrade} / {@code levelTest} is set, by {@code kind}.
 */
public record ResultShare(String id, Kind kind, String lang, String displayName, Instant createdAt, AiGrade aiGrade,
		LevelResult levelTest) {

	public static final int ID_LENGTH = 16;

	private static final Pattern ID = Pattern.compile("[a-z0-9]{" + ID_LENGTH + "}");

	private static final char[] ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789".toCharArray();

	private static final SecureRandom RANDOM = new SecureRandom();

	public enum Kind {

		AI_GRADE, LEVEL_TEST;

		public String key() {
			return name().toLowerCase(Locale.ROOT);
		}

	}

	/** One graded answer: the question, score 0-10, pass, and at most two points the answer covered. */
	public record AiGrade(String slug, String topic, String title, int score, boolean passed, List<String> strengths) {

		public static final int MAX_STRENGTHS = 2;

		public static final int MAX_STRENGTH_CHARS = 140;

		public AiGrade {
			strengths = strengths == null ? List.of()
					: strengths.stream()
						.filter(s -> s != null && !s.isBlank())
						.map(s -> cut(s.strip(), MAX_STRENGTH_CHARS))
						.limit(MAX_STRENGTHS)
						.toList();
		}

	}

	/** Score of one area (topic group) of the level test. */
	public record Area(String area, int correct, int total, int percent) {
	}

	/**
	 * A finished level test: level, score 0-100, verified mark; {@code areas} = every area for a Pro attempt (what its
	 * owner's report shows), empty for a Free one, which shows only {@code weakArea}, like the owner's report.
	 */
	public record LevelResult(String level, int score, boolean verified, List<Area> areas, Area weakArea) {

		public LevelResult {
			areas = areas == null ? List.of() : List.copyOf(areas);
		}

	}

	/** 16 characters a-z0-9 from SecureRandom (about 82 bits): never sequential, not guessable. */
	public static String newId() {
		char[] out = new char[ID_LENGTH];
		for (int i = 0; i < ID_LENGTH; i++) {
			out[i] = ALPHABET[RANDOM.nextInt(ALPHABET.length)];
		}
		return new String(out);
	}

	public static boolean isId(String id) {
		return id != null && ID.matcher(id).matches();
	}

	private static String cut(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max - 1) + "…";
	}

}
