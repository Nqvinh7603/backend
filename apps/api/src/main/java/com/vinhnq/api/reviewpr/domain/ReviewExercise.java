package com.vinhnq.api.reviewpr.domain;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * A pull request "written by an AI agent" with planted issues. Everything but {@link #issues()} may go to the learner
 * before they submit; the issues (lines, categories, explanations, fixes) and {@link #cleared()} only ever leave the
 * API inside a graded result.
 */
public record ReviewExercise(String slug, int order, Level level, String topic, int minutes, Text title,
		PullRequest pr, List<ReviewFile> files, List<PlantedIssue> issues, List<Cleared> cleared, Text seniorReview) {

	public enum Level {

		JUNIOR, MID, SENIOR

	}

	public record PullRequest(int number, String branch, String base, String author, String commit, Text body) {
	}

	/**
	 * A changed file. {@code lineCount} is the size of the new version: marks address its lines (1-based), the only
	 * side a reviewer comments on in this exercise.
	 */
	public record ReviewFile(String path, String language, boolean added, int additions, int deletions,
			int lineCount, List<DiffLine> lines) {
	}

	/** Where an issue lives: lines {@code from..to} of the new version of {@code file}. */
	public record Location(String file, int from, int to) {

		/** True when [from, to] overlaps this location widened by {@code tolerance} lines on both sides. */
		public boolean overlaps(String otherFile, int otherFrom, int otherTo, int tolerance) {
			return file.equals(otherFile) && otherFrom <= to + tolerance && otherTo >= from - tolerance;
		}

		/** How many lines [from, to] shares with this location. */
		int shared(String otherFile, int otherFrom, int otherTo) {
			return file.equals(otherFile) ? Math.max(0, Math.min(to, otherTo) - Math.max(from, otherFrom) + 1) : 0;
		}

	}

	/** A link to an interview question on the site ({@code ref} = {@code <topic>/<slug>}). */
	public record RelatedQuestion(String ref, Text title) {
	}

	/**
	 * @param categories accepted tags, the first one is the expected answer (others are defensible too, so they earn
	 * full credit)
	 * @param severity how bad it is; weighs the score (HIGH 3, MEDIUM 2, LOW 1)
	 * @param locations the lines at fault, where the senior comment appears
	 * @param also other lines where pointing the issue out is just as fair (the call, the query behind it): a mark
	 * there counts, the senior comment is not repeated
	 * @param fix the corrected code (a snippet, shown after submitting)
	 */
	public record PlantedIssue(String id, List<ReviewCategory> categories, Severity severity, List<Location> locations,
			List<Location> also, Text title, Text explanation, String fixFile, String fix, List<RelatedQuestion> related) {

		public ReviewCategory category() {
			return categories.getFirst();
		}

		public boolean accepts(ReviewCategory category) {
			return categories.contains(category);
		}

		/** True when lines [from, to] point at this issue, give or take {@code tolerance} lines. */
		public boolean isAt(String file, int from, int to, int tolerance) {
			return Stream.concat(locations.stream(), also.stream()).anyMatch(l -> l.overlaps(file, from, to, tolerance));
		}

	}

	/** Lines people often suspect although they are right, and why they are. They never change the score. */
	public record Cleared(String id, List<Location> locations, Text why) {

		private int shared(String file, int from, int to) {
			return locations.stream().mapToInt(l -> l.shared(file, from, to)).sum();
		}

	}

	/** Why the lines of a false alarm are fine, when the exercise says so: the entry that covers most of them. */
	public Optional<Text> whyFine(String file, int from, int to) {
		return cleared.stream()
			.filter(c -> c.shared(file, from, to) > 0)
			.max(Comparator.comparingInt(c -> c.shared(file, from, to)))
			.map(Cleared::why);
	}

	/** A HIGH issue blocks the merge: the right call is "Request changes". */
	public boolean hasBlocker() {
		return issues.stream().anyMatch(i -> i.severity() == Severity.HIGH);
	}

	public Optional<ReviewFile> file(String path) {
		return files.stream().filter(f -> f.path().equals(path)).findFirst();
	}

}
