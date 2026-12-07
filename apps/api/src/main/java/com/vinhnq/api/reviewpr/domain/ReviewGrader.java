package com.vinhnq.api.reviewpr.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Deterministic grading of a review against the answer key.
 * <ul>
 * <li>A mark <em>hits</em> an issue when its lines overlap one of the issue's locations widened by
 * {@value #TOLERANCE} line on each side (same file).</li>
 * <li>Each issue is worth 1 point: a hit with an accepted category = 1 (FOUND), a hit with another category = 0.5
 * (PARTIAL: right line, wrong reason), no hit = 0 (MISSED). One mark counts for at most one issue; the pairing that
 * earns the most points wins (exhaustive search: at most a handful of issues).</li>
 * <li>A mark covers at most {@value #MAX_MARK_LINES} lines (the API rejects wider ones); a wider mark never hits
 * anything and counts as a false positive, so selecting a whole file cannot match every issue.</li>
 * <li>A mark that hits no issue is a false positive and costs {@value #FALSE_POSITIVE_COST} point; a second mark on an
 * issue that is already paired is a duplicate and costs nothing.</li>
 * <li>Score = max(0, points - penalties) / issues, as a whole percentage.</li>
 * </ul>
 */
public final class ReviewGrader {

	public static final int TOLERANCE = 1;

	public static final double FALSE_POSITIVE_COST = 0.25;

	public static final int MAX_MARKS = 40;

	public static final int MAX_NOTE = 280;

	/** Widest mark: an issue is pointed at, not a file. */
	public static final int MAX_MARK_LINES = 5;

	private ReviewGrader() {
	}

	public record Mark(String file, int from, int to, ReviewCategory category, String note) {
	}

	public enum Status {

		FOUND, PARTIAL, MISSED

	}

	public enum Verdict {

		HIT, PARTIAL, DUPLICATE, FALSE_POSITIVE

	}

	/** @param mark index into the submitted marks, or null when the issue was missed */
	public record IssueOutcome(ReviewExercise.PlantedIssue issue, Status status, Integer mark,
			ReviewCategory yourCategory) {
	}

	/** @param issueId the issue this mark was paired with (HIT, PARTIAL) or overlaps (DUPLICATE); null otherwise */
	public record MarkOutcome(int index, Verdict verdict, String issueId) {
	}

	public record Result(int score, int found, int partial, int missed, int falsePositives,
			List<IssueOutcome> issues, List<MarkOutcome> marks) {
	}

	public static Result grade(ReviewExercise exercise, List<Mark> marks) {
		List<ReviewExercise.PlantedIssue> issues = exercise.issues();
		int[] best = new int[issues.size()];
		Arrays.fill(best, -1);
		search(issues, marks, 0, new int[issues.size()], new boolean[marks.size()], 0, best, new int[] { -1 });

		List<IssueOutcome> issueOutcomes = new ArrayList<>();
		String[] pairedWith = new String[marks.size()];
		int halfPoints = 0;
		int found = 0;
		int partial = 0;
		for (int i = 0; i < issues.size(); i++) {
			ReviewExercise.PlantedIssue issue = issues.get(i);
			int m = best[i];
			if (m < 0) {
				issueOutcomes.add(new IssueOutcome(issue, Status.MISSED, null, null));
				continue;
			}
			pairedWith[m] = issue.id();
			ReviewCategory category = marks.get(m).category();
			boolean exact = issue.accepts(category);
			halfPoints += exact ? 2 : 1;
			if (exact) {
				found++;
			}
			else {
				partial++;
			}
			issueOutcomes.add(new IssueOutcome(issue, exact ? Status.FOUND : Status.PARTIAL, m, category));
		}

		List<MarkOutcome> markOutcomes = new ArrayList<>();
		int falsePositives = 0;
		for (int m = 0; m < marks.size(); m++) {
			Mark mark = marks.get(m);
			if (pairedWith[m] != null) {
				String id = pairedWith[m];
				boolean exact = issues.stream().anyMatch(issue -> issue.id().equals(id) && issue.accepts(mark.category()));
				markOutcomes.add(new MarkOutcome(m, exact ? Verdict.HIT : Verdict.PARTIAL, id));
				continue;
			}
			String overlapping = issues.stream()
				.filter(issue -> hits(issue, mark))
				.map(ReviewExercise.PlantedIssue::id)
				.findFirst()
				.orElse(null);
			if (overlapping == null) {
				falsePositives++;
				markOutcomes.add(new MarkOutcome(m, Verdict.FALSE_POSITIVE, null));
			}
			else {
				markOutcomes.add(new MarkOutcome(m, Verdict.DUPLICATE, overlapping));
			}
		}

		double points = Math.max(0, halfPoints / 2.0 - FALSE_POSITIVE_COST * falsePositives);
		int score = issues.isEmpty() ? 0 : (int) Math.round(100 * points / issues.size());
		return new Result(score, found, partial, issues.size() - found - partial, falsePositives,
				List.copyOf(issueOutcomes), List.copyOf(markOutcomes));
	}

	static boolean hits(ReviewExercise.PlantedIssue issue, Mark mark) {
		if (mark.to() - mark.from() + 1 > MAX_MARK_LINES) {
			return false;
		}
		return issue.locations().stream().anyMatch(l -> l.overlaps(mark.file(), mark.from(), mark.to(), TOLERANCE));
	}

	/** Exhaustive pairing: issue i takes no mark or one free mark that hits it; keeps the highest-scoring pairing. */
	private static void search(List<ReviewExercise.PlantedIssue> issues, List<Mark> marks, int i, int[] current,
			boolean[] used, int value, int[] best, int[] bestValue) {
		if (i == issues.size()) {
			if (value > bestValue[0]) {
				bestValue[0] = value;
				System.arraycopy(current, 0, best, 0, current.length);
			}
			return;
		}
		ReviewExercise.PlantedIssue issue = issues.get(i);
		for (int m = 0; m < marks.size(); m++) {
			Mark mark = marks.get(m);
			if (used[m] || !hits(issue, mark)) {
				continue;
			}
			used[m] = true;
			current[i] = m;
			search(issues, marks, i + 1, current, used, value + (issue.accepts(mark.category()) ? 2 : 1), best,
					bestValue);
			used[m] = false;
		}
		current[i] = -1;
		search(issues, marks, i + 1, current, used, value, best, bestValue);
	}

}
