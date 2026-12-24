package com.vinhnq.api.reviewpr.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Deterministic grading of a review against the answer key.
 * <ul>
 * <li>A mark <em>hits</em> an issue when its lines overlap one of the issue's locations widened by
 * {@value #TOLERANCE} line on each side (same file).</li>
 * <li>Each issue weighs its {@link Severity#weight() severity} (HIGH 3, MEDIUM 2, LOW 1): a hit with an accepted
 * category earns the full weight (FOUND), a hit with another category half of it (PARTIAL: right line, wrong reason),
 * no hit nothing (MISSED). One mark counts for at most one issue; the pairing that earns the most wins (exhaustive
 * search: at most a handful of issues).</li>
 * <li>A {@link ReviewCategory#NIT NIT} mark is a non-blocking remark: it never pairs with an issue (calling a real
 * problem a nit is a miss) and is never a false alarm.</li>
 * <li>A mark covers at most {@value #MAX_MARK_LINES} lines (the API rejects wider ones); a wider mark never hits
 * anything and counts as a false positive, so selecting a whole file cannot match every issue.</li>
 * <li>Any other mark that hits no issue is a false positive and costs {@value #FALSE_POSITIVE_COST} weight; a second
 * mark on an issue that is already paired is a duplicate and costs nothing.</li>
 * <li>Points = max(0, earned - penalties) / total weight, as a whole percentage. Then the decision: approving a PR
 * that has a HIGH issue costs {@value #APPROVE_BLOCKER_PENALTY} points (floor 0); requesting changes is always
 * defensible since every PR here has planted issues.</li>
 * </ul>
 */
public final class ReviewGrader {

	public static final int TOLERANCE = 1;

	public static final double FALSE_POSITIVE_COST = 0.5;

	public static final int APPROVE_BLOCKER_PENALTY = 15;

	public static final int MAX_MARKS = 40;

	public static final int MAX_NOTE = 280;

	public static final int MAX_SUMMARY = 2000;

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

		HIT, PARTIAL, DUPLICATE, FALSE_POSITIVE, NIT

	}

	/** @param mark index into the submitted marks, or null when the issue was missed */
	public record IssueOutcome(ReviewExercise.PlantedIssue issue, Status status, Integer mark,
			ReviewCategory yourCategory) {
	}

	/**
	 * @param issueId the issue this mark was paired with (HIT, PARTIAL) or overlaps (DUPLICATE, NIT); null otherwise
	 * @param why why these lines are fine (FALSE_POSITIVE on lines the exercise explains); null otherwise
	 */
	public record MarkOutcome(int index, Verdict verdict, String issueId, Text why) {
	}

	/**
	 * @param decision what the reviewer chose (null: not given, no feedback on it)
	 * @param expectedDecision REQUEST_CHANGES when the PR has a HIGH issue, else null (either call is defensible)
	 * @param decisionPenalty points taken off for approving a blocker (0 or {@value #APPROVE_BLOCKER_PENALTY})
	 */
	public record Result(int score, int found, int partial, int missed, int falsePositives,
			List<IssueOutcome> issues, List<MarkOutcome> marks, ReviewDecision decision,
			ReviewDecision expectedDecision, int decisionPenalty) {
	}

	public static Result grade(ReviewExercise exercise, List<Mark> marks) {
		return grade(exercise, marks, null);
	}

	public static Result grade(ReviewExercise exercise, List<Mark> marks, ReviewDecision decision) {
		List<ReviewExercise.PlantedIssue> issues = exercise.issues();
		int[] best = new int[issues.size()];
		Arrays.fill(best, -1);
		search(issues, marks, 0, new int[issues.size()], new boolean[marks.size()], 0, best, new int[] { -1 });

		List<IssueOutcome> issueOutcomes = new ArrayList<>();
		String[] pairedWith = new String[marks.size()];
		int halfPoints = 0;
		int totalWeight = 0;
		int found = 0;
		int partial = 0;
		for (int i = 0; i < issues.size(); i++) {
			ReviewExercise.PlantedIssue issue = issues.get(i);
			totalWeight += issue.severity().weight();
			int m = best[i];
			if (m < 0) {
				issueOutcomes.add(new IssueOutcome(issue, Status.MISSED, null, null));
				continue;
			}
			pairedWith[m] = issue.id();
			ReviewCategory category = marks.get(m).category();
			boolean exact = issue.accepts(category);
			halfPoints += issue.severity().weight() * (exact ? 2 : 1);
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
				markOutcomes.add(new MarkOutcome(m, exact ? Verdict.HIT : Verdict.PARTIAL, id, null));
				continue;
			}
			String overlapping = issues.stream()
				.filter(issue -> overlaps(issue, mark))
				.map(ReviewExercise.PlantedIssue::id)
				.findFirst()
				.orElse(null);
			if (mark.category() == ReviewCategory.NIT) {
				markOutcomes.add(new MarkOutcome(m, Verdict.NIT, overlapping, null));
			}
			else if (overlapping == null) {
				falsePositives++;
				markOutcomes.add(new MarkOutcome(m, Verdict.FALSE_POSITIVE, null,
						exercise.whyFine(mark.file(), mark.from(), mark.to()).orElse(null)));
			}
			else {
				markOutcomes.add(new MarkOutcome(m, Verdict.DUPLICATE, overlapping, null));
			}
		}

		double points = Math.max(0, halfPoints / 2.0 - FALSE_POSITIVE_COST * falsePositives);
		int base = totalWeight == 0 ? 0 : (int) Math.round(100 * points / totalWeight);
		ReviewDecision expected = exercise.hasBlocker() ? ReviewDecision.REQUEST_CHANGES : null;
		int penalty = decision == ReviewDecision.APPROVE && expected == ReviewDecision.REQUEST_CHANGES
				? APPROVE_BLOCKER_PENALTY : 0;
		return new Result(Math.max(0, base - penalty), found, partial, issues.size() - found - partial,
				falsePositives, List.copyOf(issueOutcomes), List.copyOf(markOutcomes), decision, expected, penalty);
	}

	/** A NIT never pairs with an issue; other marks pair when they overlap it and are at most MAX_MARK_LINES wide. */
	static boolean hits(ReviewExercise.PlantedIssue issue, Mark mark) {
		return mark.category() != ReviewCategory.NIT && overlaps(issue, mark);
	}

	private static boolean overlaps(ReviewExercise.PlantedIssue issue, Mark mark) {
		if (mark.to() - mark.from() + 1 > MAX_MARK_LINES) {
			return false;
		}
		return issue.isAt(mark.file(), mark.from(), mark.to(), TOLERANCE);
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
		int weight = issue.severity().weight();
		for (int m = 0; m < marks.size(); m++) {
			Mark mark = marks.get(m);
			if (used[m] || !hits(issue, mark)) {
				continue;
			}
			used[m] = true;
			current[i] = m;
			search(issues, marks, i + 1, current, used, value + weight * (issue.accepts(mark.category()) ? 2 : 1),
					best, bestValue);
			used[m] = false;
		}
		current[i] = -1;
		search(issues, marks, i + 1, current, used, value, best, bestValue);
	}

}
