package com.vinhnq.api.reviewpr.application;

import com.vinhnq.api.pro.application.Entitlements;
import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.reviewpr.domain.ReviewDecision;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import com.vinhnq.api.reviewpr.domain.ReviewGrader;
import com.vinhnq.api.reviewpr.domain.ReviewProgress;
import com.vinhnq.api.reviewpr.persistence.ReviewPrRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lists exercises with the member's progress, grades a submitted review and records the attempt.
 * <p>
 * Plan check (Pro Max, {@link Entitlements}; Free 1 trial exercise, Pro 3, Max / staff all): the list is open to the
 * whole flag audience; opening one exercise is {@code canUse} (403 {@code max_required} when locked, so a locked member
 * never gets the diff); the first submit is the "start" that spends a trial, in the submit's transaction (a refused or
 * failed submit spends nothing). An exercise only open read-only (Max ended, no trial left) takes no new submit.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReviewPrService {

	private final ReviewPrCatalog catalog;

	private final ReviewPrRepository attempts;

	private final Entitlements entitlements;

	public record Listed(ReviewExercise exercise, ReviewProgress progress) {
	}

	public record Graded(ReviewExercise exercise, ReviewGrader.Result result, ReviewProgress progress) {
	}

	@Transactional(readOnly = true)
	public List<Listed> list(long userId) {
		Map<String, ReviewProgress> progress = attempts.progress(userId);
		return catalog.all()
			.stream()
			.map(e -> new Listed(e, progress.getOrDefault(e.slug(), ReviewProgress.NONE)))
			.toList();
	}

	@Transactional(readOnly = true)
	public Listed get(long userId, String slug) {
		ReviewExercise exercise = require(slug);
		if (!entitlements.canUse(userId, Feature.REVIEW_PR, slug).allowed()) {
			throw maxRequired();
		}
		return new Listed(exercise, attempts.progress(userId).getOrDefault(slug, ReviewProgress.NONE));
	}

	@Transactional
	public Graded submit(long userId, String slug, List<ReviewGrader.Mark> marks, ReviewDecision decision) {
		ReviewExercise exercise = require(slug);
		validate(exercise, marks);
		FeatureAccess access = entitlements.start(userId, Feature.REVIEW_PR, slug);
		if (access.readOnly()) {
			throw maxRequired();
		}
		ReviewGrader.Result result = ReviewGrader.grade(exercise, marks, decision);
		attempts.save(userId, slug, result);
		return new Graded(exercise, result, attempts.progress(userId).getOrDefault(slug, ReviewProgress.NONE));
	}

	private static ProException maxRequired() {
		return new ProException(403, "max_required", "Pro Max is required for this exercise");
	}

	private ReviewExercise require(String slug) {
		return catalog.find(slug).orElseThrow(() -> new NotFoundException("No such exercise"));
	}

	/** Marks point at existing lines of a file of this PR, at most MAX_MARK_LINES wide; at most MAX_MARKS; notes at most MAX_NOTE chars. */
	static void validate(ReviewExercise exercise, List<ReviewGrader.Mark> marks) {
		if (marks.size() > ReviewGrader.MAX_MARKS) {
			throw new InvalidInputException("At most " + ReviewGrader.MAX_MARKS + " marks");
		}
		for (ReviewGrader.Mark mark : marks) {
			ReviewExercise.ReviewFile file = exercise.file(mark.file())
				.orElseThrow(() -> new InvalidInputException("Unknown file " + mark.file()));
			if (mark.category() == null) {
				throw new InvalidInputException("category is required");
			}
			if (mark.from() < 1 || mark.to() < mark.from() || mark.to() > file.lineCount()) {
				throw new InvalidInputException("Lines out of range in " + mark.file());
			}
			if (mark.to() - mark.from() + 1 > ReviewGrader.MAX_MARK_LINES) {
				throw new InvalidInputException("A mark covers at most " + ReviewGrader.MAX_MARK_LINES + " lines");
			}
			if (mark.note() != null && mark.note().length() > ReviewGrader.MAX_NOTE) {
				throw new InvalidInputException("Note longer than " + ReviewGrader.MAX_NOTE + " characters");
			}
		}
	}

}
