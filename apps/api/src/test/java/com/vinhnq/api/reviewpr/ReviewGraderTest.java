package com.vinhnq.api.reviewpr;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.reviewpr.domain.DiffLine;
import com.vinhnq.api.reviewpr.domain.ReviewCategory;
import com.vinhnq.api.reviewpr.domain.ReviewDecision;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import com.vinhnq.api.reviewpr.domain.ReviewExercise.Location;
import com.vinhnq.api.reviewpr.domain.ReviewExercise.PlantedIssue;
import com.vinhnq.api.reviewpr.domain.ReviewGrader;
import com.vinhnq.api.reviewpr.domain.ReviewGrader.Mark;
import com.vinhnq.api.reviewpr.domain.ReviewGrader.Status;
import com.vinhnq.api.reviewpr.domain.ReviewGrader.Verdict;
import com.vinhnq.api.reviewpr.domain.Severity;
import com.vinhnq.api.reviewpr.domain.Text;
import com.vinhnq.api.reviewpr.domain.UnifiedDiff;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Grading rules (ReviewGrader javadoc) on a hand-made answer key: A.java has a BUG at 10-11, a SECURITY issue at 30. */
class ReviewGraderTest {

	static final ReviewExercise PR = exercise(
			issue("race", List.of(ReviewCategory.BUG), new Location("A.java", 10, 11)),
			issue("injection", List.of(ReviewCategory.SECURITY, ReviewCategory.BUG), new Location("A.java", 30, 30),
					new Location("B.java", 5, 5)));

	@Test
	void givenEveryIssueMarkedWithTheRightCategory_whenGraded_thenFullScore() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 11, ReviewCategory.BUG), mark("A.java", 30, ReviewCategory.SECURITY)));

		assertThat(r.score()).isEqualTo(100);
		assertThat(r.found()).isEqualTo(2);
		assertThat(r.issues()).extracting(ReviewGrader.IssueOutcome::status).containsOnly(Status.FOUND);
		assertThat(r.marks()).extracting(ReviewGrader.MarkOutcome::verdict).containsOnly(Verdict.HIT);
	}

	@Test
	void givenRightLineWrongCategory_whenGraded_thenHalfCreditForThatIssue() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 10, ReviewCategory.PERFORMANCE), mark("A.java", 30, ReviewCategory.SECURITY)));

		assertThat(r.score()).isEqualTo(75);
		assertThat(r.partial()).isEqualTo(1);
		assertThat(r.issues().getFirst().status()).isEqualTo(Status.PARTIAL);
		assertThat(r.issues().getFirst().yourCategory()).isEqualTo(ReviewCategory.PERFORMANCE);
		assertThat(r.marks().getFirst().verdict()).isEqualTo(Verdict.PARTIAL);
	}

	@Test
	void givenAnAlternativeAcceptedCategoryOrAnotherLocation_whenGraded_thenFullCredit() {
		ReviewGrader.Result r = ReviewGrader.grade(PR, List.of(mark("B.java", 5, ReviewCategory.BUG)));

		assertThat(r.issues().get(1).status()).isEqualTo(Status.FOUND);
		assertThat(r.score()).isEqualTo(50);
	}

	@Test
	void givenOneLineOffOrARangeAroundTheIssue_whenGraded_thenStillAHit() {
		ReviewGrader.Result offByOne = ReviewGrader.grade(PR, List.of(mark("A.java", 12, ReviewCategory.BUG)));
		ReviewGrader.Result range = ReviewGrader.grade(PR,
				List.of(new Mark("A.java", 5, 9, ReviewCategory.BUG, "whole method")));
		ReviewGrader.Result twoOff = ReviewGrader.grade(PR, List.of(mark("A.java", 13, ReviewCategory.BUG)));

		assertThat(offByOne.found()).isEqualTo(1);
		assertThat(range.found()).isEqualTo(1);
		assertThat(twoOff.found()).isZero();
		assertThat(twoOff.falsePositives()).isEqualTo(1);
	}

	@Test
	void givenFalsePositives_whenGraded_thenShownAndLightlyPenalised() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 11, ReviewCategory.BUG), mark("A.java", 30, ReviewCategory.SECURITY),
						mark("A.java", 20, ReviewCategory.DESIGN), mark("B.java", 1, ReviewCategory.BUG)));

		// 2 points - 2 x 0.25 = 1.5 of 2.
		assertThat(r.score()).isEqualTo(75);
		assertThat(r.falsePositives()).isEqualTo(2);
		assertThat(r.marks()).extracting(ReviewGrader.MarkOutcome::verdict)
			.containsExactly(Verdict.HIT, Verdict.HIT, Verdict.FALSE_POSITIVE, Verdict.FALSE_POSITIVE);
	}

	@Test
	void givenMarksEverywhere_whenGraded_thenPenaltiesCancelTheScoreButNeverBelowZero() {
		List<Mark> spam = java.util.stream.IntStream.rangeClosed(1, 40)
			.mapToObj(line -> mark("A.java", line, ReviewCategory.BUG))
			.toList();

		ReviewGrader.Result r = ReviewGrader.grade(PR, spam);

		assertThat(r.score()).isZero();
		assertThat(r.found()).isEqualTo(2);
	}

	@Test
	void givenAMarkSpanningTheWholeFile_whenGraded_thenItHitsNothingAndIsAFalseAlarm() {
		ReviewGrader.Result r = ReviewGrader.grade(PR, List.of(new Mark("A.java", 1, 40, ReviewCategory.BUG, null),
				new Mark("A.java", 26, 31, ReviewCategory.SECURITY, "six lines")));

		assertThat(r.score()).isZero();
		assertThat(r.found() + r.partial()).isZero();
		assertThat(r.falsePositives()).isEqualTo(2);
		assertThat(ReviewGrader.grade(PR, List.of(new Mark("A.java", 26, 30, ReviewCategory.SECURITY, null))).found())
			.as("five lines is still a valid mark")
			.isEqualTo(1);
	}

	@Test
	void givenTwoMarksOnTheSameIssue_whenGraded_thenTheSecondIsADuplicateAndCostsNothing() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 10, ReviewCategory.BUG), mark("A.java", 11, ReviewCategory.BUG)));

		assertThat(r.falsePositives()).isZero();
		assertThat(r.score()).isEqualTo(50);
		assertThat(r.marks().get(1).verdict()).isEqualTo(Verdict.DUPLICATE);
		assertThat(r.marks().get(1).issueId()).isEqualTo("race");
	}

	@Test
	void givenOneMarkThatCouldMatchTwoIssues_whenGraded_thenThePairingWithMostPointsWins() {
		ReviewExercise close = exercise(issue("a", List.of(ReviewCategory.BUG), new Location("A.java", 10, 10)),
				issue("b", List.of(ReviewCategory.PERFORMANCE), new Location("A.java", 12, 12)));

		// Line 11 is within tolerance of both; line 12 only of "b". Best pairing: 11 -> a, 12 -> b.
		ReviewGrader.Result r = ReviewGrader.grade(close,
				List.of(mark("A.java", 11, ReviewCategory.PERFORMANCE), mark("A.java", 12, ReviewCategory.BUG)));

		assertThat(r.found() * 2 + r.partial()).isEqualTo(2);
		assertThat(r.falsePositives()).isZero();
	}

	@Test
	void givenAnEmptyReview_whenGraded_thenZeroAndEveryIssueMissed() {
		ReviewGrader.Result r = ReviewGrader.grade(PR, List.of());

		assertThat(r.score()).isZero();
		assertThat(r.missed()).isEqualTo(2);
		assertThat(r.issues()).extracting(ReviewGrader.IssueOutcome::mark).containsOnlyNulls();
	}

	@Test
	void givenTwoVersions_whenDiffed_thenHunksWithThreeLinesOfContextAndGaps() {
		List<String> before = java.util.stream.IntStream.rangeClosed(1, 20).mapToObj(i -> "line " + i).toList();
		List<String> after = new java.util.ArrayList<>(before);
		after.set(9, "changed 10");
		after.add(15, "inserted");

		List<DiffLine> diff = UnifiedDiff.of(before, after);

		assertThat(diff.getFirst().kind()).isEqualTo(DiffLine.Kind.GAP);
		assertThat(diff.getFirst().skipped()).isEqualTo(6);
		assertThat(diff).filteredOn(l -> l.kind() == DiffLine.Kind.DEL).extracting(DiffLine::text).containsExactly("line 10");
		assertThat(diff).filteredOn(l -> l.kind() == DiffLine.Kind.ADD)
			.extracting(DiffLine::newLine)
			.containsExactly(10, 16);
		assertThat(diff.getLast().kind()).isEqualTo(DiffLine.Kind.GAP);
	}

	@Test
	void givenIssuesOfDifferentSeverity_whenOnlyTheHighOneIsFound_thenTheScoreFollowsTheWeights() {
		ReviewExercise weighted = exercise(
				issue("sqli", List.of(ReviewCategory.SECURITY), Severity.HIGH, new Location("A.java", 10, 10)),
				issue("index", List.of(ReviewCategory.PERFORMANCE), Severity.LOW, new Location("A.java", 30, 30)));

		// HIGH weighs 3, LOW 1: finding only the HIGH one is 3 of 4.
		assertThat(ReviewGrader.grade(weighted, List.of(mark("A.java", 10, ReviewCategory.SECURITY))).score())
			.isEqualTo(75);
		assertThat(ReviewGrader.grade(weighted, List.of(mark("A.java", 30, ReviewCategory.PERFORMANCE))).score())
			.isEqualTo(25);
	}

	@Test
	void givenANitOnAPlantedIssue_whenGraded_thenTheIssueIsMissedButTheNitIsNoFalseAlarm() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 10, ReviewCategory.NIT), mark("A.java", 20, ReviewCategory.NIT)));

		assertThat(r.issues().getFirst().status()).isEqualTo(Status.MISSED);
		assertThat(r.falsePositives()).isZero();
		assertThat(r.score()).isZero();
		assertThat(r.marks()).extracting(ReviewGrader.MarkOutcome::verdict).containsOnly(Verdict.NIT);
		assertThat(r.marks().getFirst().issueId()).as("the nit sits on a real issue").isEqualTo("race");
		assertThat(r.marks().get(1).issueId()).isNull();
	}

	@Test
	void givenNitsNextToARealComment_whenGraded_thenTheyCostNothing() {
		ReviewGrader.Result r = ReviewGrader.grade(PR, List.of(mark("A.java", 11, ReviewCategory.BUG),
				mark("A.java", 30, ReviewCategory.SECURITY), mark("A.java", 3, ReviewCategory.NIT)));

		assertThat(r.score()).isEqualTo(100);
	}

	@Test
	void givenAPrWithAHighIssue_whenApproved_thenPenalisedAndRequestChangesIsExpected() {
		ReviewExercise blocker = exercise(
				issue("sqli", List.of(ReviewCategory.SECURITY), Severity.HIGH, new Location("A.java", 10, 10)));
		List<Mark> all = List.of(mark("A.java", 10, ReviewCategory.SECURITY));

		ReviewGrader.Result approved = ReviewGrader.grade(blocker, all, ReviewDecision.APPROVE);
		ReviewGrader.Result changes = ReviewGrader.grade(blocker, all, ReviewDecision.REQUEST_CHANGES);
		ReviewGrader.Result emptyApproved = ReviewGrader.grade(blocker, List.of(), ReviewDecision.APPROVE);

		assertThat(approved.score()).isEqualTo(100 - ReviewGrader.APPROVE_BLOCKER_PENALTY);
		assertThat(approved.decisionPenalty()).isEqualTo(ReviewGrader.APPROVE_BLOCKER_PENALTY);
		assertThat(approved.expectedDecision()).isEqualTo(ReviewDecision.REQUEST_CHANGES);
		assertThat(changes.score()).isEqualTo(100);
		assertThat(changes.decisionPenalty()).isZero();
		assertThat(emptyApproved.score()).as("never below zero").isZero();
	}

	@Test
	void givenAPrWithoutAHighIssue_whenApproved_thenNoPenaltyAndNoExpectedDecision() {
		ReviewGrader.Result r = ReviewGrader.grade(PR,
				List.of(mark("A.java", 11, ReviewCategory.BUG), mark("A.java", 30, ReviewCategory.SECURITY)),
				ReviewDecision.APPROVE);

		assertThat(r.score()).isEqualTo(100);
		assertThat(r.expectedDecision()).isNull();
		assertThat(r.decision()).isEqualTo(ReviewDecision.APPROVE);
	}

	private static Mark mark(String file, int line, ReviewCategory category) {
		return new Mark(file, line, line, category, null);
	}

	private static PlantedIssue issue(String id, List<ReviewCategory> categories, Location... locations) {
		return issue(id, categories, Severity.MEDIUM, locations);
	}

	private static PlantedIssue issue(String id, List<ReviewCategory> categories, Severity severity,
			Location... locations) {
		Text t = new Text("vi", "en");
		return new PlantedIssue(id, categories, severity, List.of(locations), t, t, "A.java", "fix", List.of());
	}

	private static ReviewExercise exercise(PlantedIssue... issues) {
		return new ReviewExercise("t", 1, ReviewExercise.Level.JUNIOR, "security", 5, new Text("t", "t"), null,
				List.of(), List.of(issues), new Text("r", "r"));
	}

}
