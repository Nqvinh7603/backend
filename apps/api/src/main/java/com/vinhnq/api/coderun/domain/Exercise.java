package com.vinhnq.api.coderun.domain;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * A runnable exercise (resources/exercises/&lt;slug&gt;/, format in exercises/README.md). An exercise may belong to a
 * MiniWallet lab ({@code lab}, the lab's post slug: the editor then also shows on /project/&lt;lab&gt;/) or stand alone
 * in the "Luyện code" catalog. {@code solution} never leaves the API unless {@link #solutionUnlocked} says so.
 */
public record Exercise(String slug, Map<String, String> titles, Map<String, String> statements, String starter,
		List<TestCase> examples, List<TestCase> hidden, int timeLimitMs, int memoryMb, Meta meta, String solution) {

	/** Submissions that compiled but were not accepted, after which the reference solution opens. */
	public static final int SOLUTION_AFTER_FAILED_SUBMITS = 3;

	public enum Kind {

		/** Write the code from a starter skeleton. */
		WRITE("write"),
		/** The starter is code an AI wrote and claimed correct ({@code aiClaim}); find and fix the bug. */
		FIX_AI("fix-ai");

		private final String key;

		Kind(String key) {
			this.key = key;
		}

		public String key() {
			return key;
		}

		public static Kind of(String key) {
			for (Kind kind : values()) {
				if (kind.key.equals(key)) {
					return kind;
				}
			}
			throw new IllegalArgumentException("kind must be write or fix-ai, got " + key);
		}

	}

	public enum Difficulty {

		EASY, MEDIUM, HARD;

		public String key() {
			return name().toLowerCase(java.util.Locale.ROOT);
		}

		public static Difficulty of(String key) {
			for (Difficulty difficulty : values()) {
				if (difficulty.key().equals(key)) {
					return difficulty;
				}
			}
			throw new IllegalArgumentException("difficulty must be easy, medium or hard, got " + key);
		}

	}

	public enum Access {

		/** Any signed-in member can run and submit. */
		FREE,
		/** Running and submitting need Pro or a Pro trial use (reading the exercise does not). */
		PRO,
		/** The hardest exercises: running and submitting need Pro, never a trial use. */
		PRO_ONLY;

		public String key() {
			return name().toLowerCase(java.util.Locale.ROOT);
		}

		/** Whether running needs Pro (or, for {@link #PRO} only, a trial use). */
		public boolean needsPro() {
			return this != FREE;
		}

		public static Access of(String key) {
			for (Access access : values()) {
				if (access.key().equals(key)) {
					return access;
				}
			}
			throw new IllegalArgumentException("access must be free, pro or pro_only, got " + key);
		}

	}

	/** A hint in both languages; hints are revealed one by one, in order. */
	public record Hint(Map<String, String> text) {

		public Hint {
			text = Map.copyOf(text);
		}

		public String text(String locale) {
			return text.getOrDefault(locale, text.get("vi"));
		}

	}

	/**
	 * Catalog metadata. {@code aiClaims} is empty unless kind is FIX_AI; {@code lab} is null for a standalone exercise.
	 */
	public record Meta(Kind kind, Difficulty difficulty, int minutes, String topic, Access access, String lab, int order,
			List<Hint> hints, Map<String, String> aiClaims) {

		public Meta {
			hints = List.copyOf(hints);
			aiClaims = Map.copyOf(aiClaims);
		}

		public String aiClaim(String locale) {
			return aiClaims.isEmpty() ? null : aiClaims.getOrDefault(locale, aiClaims.get("vi"));
		}

	}

	public Exercise {
		titles = Map.copyOf(titles);
		statements = Map.copyOf(statements);
		examples = List.copyOf(examples);
		hidden = List.copyOf(hidden);
	}

	public String title(String locale) {
		return titles.getOrDefault(locale, titles.get("vi"));
	}

	public String statement(String locale) {
		return statements.getOrDefault(locale, statements.get("vi"));
	}

	/** RUN = the visible examples; SUBMIT = examples then hidden tests. */
	public List<TestCase> testsFor(RunMode mode) {
		if (mode == RunMode.RUN) {
			return examples;
		}
		return java.util.stream.Stream.concat(examples.stream(), hidden.stream()).toList();
	}

	/**
	 * What each hidden test that ran and failed was trying, by test index (vi, en). Read from the exercise when a run is
	 * shown, never stored with it, so a better note also reaches runs graded before it.
	 */
	public Map<Integer, Map<String, String>> notesOfFailed(RunMode mode, GradedRun graded) {
		List<TestCase> tests = testsFor(mode);
		Map<Integer, Map<String, String>> notes = new TreeMap<>();
		for (GradedRun.GradedTest test : graded.tests()) {
			boolean failed = test.verdict() != Verdict.PASSED && test.verdict() != Verdict.NOT_RUN;
			if (test.hidden() && failed && test.index() < tests.size() && !tests.get(test.index()).note().isEmpty()) {
				notes.put(test.index(), tests.get(test.index()).note());
			}
		}
		return notes;
	}

	/** The reference solution opens once the member solved it, or after enough failed (compiled) submissions. */
	public static boolean solutionUnlocked(ExerciseProgress progress) {
		return progress.solved() || progress.failedSubmits() >= SOLUTION_AFTER_FAILED_SUBMITS;
	}

}
