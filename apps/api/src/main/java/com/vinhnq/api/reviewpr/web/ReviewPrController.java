package com.vinhnq.api.reviewpr.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.reviewpr.application.ReviewPrService;
import com.vinhnq.api.reviewpr.domain.DiffLine;
import com.vinhnq.api.reviewpr.domain.ReviewCategory;
import com.vinhnq.api.reviewpr.domain.ReviewDecision;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import com.vinhnq.api.reviewpr.domain.ReviewGrader;
import com.vinhnq.api.reviewpr.domain.Text;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Review an AI-written PR". Behind {@link Flag#REVIEW_PR}: anyone else gets 404, as if the feature did not
 * exist (guests: 401 from the security chain, like every member endpoint). Inside it, one exercise is a Pro Max item
 * (403 {@code max_required} once the member's trials are used, see {@link ReviewPrService}). The answer key (issues,
 * explanations, fixes) only leaves the API in the response of a submit.
 */
@RestController
@Tag(name = "Review PR", description = "Review an AI-written pull request; graded against planted issues")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReviewPrController {

	private final ReviewPrService service;

	private final FeatureFlags flags;

	@Operation(summary = "Exercises with the member's attempts and best score")
	@GetMapping("/api/review-pr")
	ResponseEntity<ListResponse> list(Authentication authentication) {
		long userId = allowed(authentication);
		List<ListItem> items = service.list(userId).stream().map(ListItem::of).toList();
		return noStore(new ListResponse(items));
	}

	@Operation(summary = "One exercise: PR metadata and the diff, never the planted issues")
	@GetMapping("/api/review-pr/{slug}")
	ResponseEntity<DetailResponse> get(Authentication authentication, @PathVariable String slug) {
		long userId = allowed(authentication);
		return noStore(DetailResponse.of(service.get(userId, slug)));
	}

	@Operation(summary = "Submit a review: graded at once, the attempt is saved, the answer key comes back")
	@PostMapping("/api/review-pr/{slug}/submissions")
	ResponseEntity<GradedResponse> submit(Authentication authentication, @PathVariable String slug,
			@RequestBody SubmitBody body) {
		long userId = allowed(authentication);
		if (body == null || body.marks() == null) {
			throw new InvalidInputException("marks is required");
		}
		List<ReviewGrader.Mark> marks = body.marks().stream().map(MarkBody::toMark).toList();
		ReviewDecision decision = null;
		if (body.decision() != null) {
			decision = ReviewDecision.fromKey(body.decision())
				.orElseThrow(() -> new InvalidInputException("decision is APPROVE|REQUEST_CHANGES"));
		}
		// The summary is the learner's own write-up, shown next to the model review on their screen; not stored.
		if (body.summary() != null && body.summary().length() > ReviewGrader.MAX_SUMMARY) {
			throw new InvalidInputException("Summary longer than " + ReviewGrader.MAX_SUMMARY + " characters");
		}
		return noStore(GradedResponse.of(service.submit(userId, slug, marks, decision)));
	}

	/**
	 * The feature gate of Review PR (every endpoint). Anyone outside the flag audience gets 404, as if the feature did
	 * not exist.
	 * <p>
	 * Who gets in is the {@link Flag#REVIEW_PR} audience, set in /admin/access. The plan check (trials / Pro Max) is
	 * {@link ReviewPrService}'s: {@code canUse} on opening an exercise, {@code start} on the first submit.
	 */
	private long allowed(Authentication authentication) {
		if (!flags.isEnabled(Flag.REVIEW_PR, authentication)
				|| !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	record ListResponse(List<ListItem> items) {
	}

	record ListItem(String slug, int order, String level, String topic, int minutes, Text title, int files,
			int attempts, int best, Instant lastAt) {

		static ListItem of(ReviewPrService.Listed l) {
			ReviewExercise e = l.exercise();
			return new ListItem(e.slug(), e.order(), e.level().name(), e.topic(), e.minutes(), e.title(),
					e.files().size(), l.progress().attempts(), l.progress().best(), l.progress().lastAt());
		}

	}

	record LineBody(String kind, Integer oldLine, Integer newLine, String text, Integer skipped) {

		static LineBody of(DiffLine l) {
			return new LineBody(l.kind().name(), l.oldLine(), l.newLine(), l.text(),
					l.kind() == DiffLine.Kind.GAP ? l.skipped() : null);
		}

	}

	record FileBody(String path, String language, boolean added, int additions, int deletions, int lineCount,
			List<LineBody> lines) {

		static FileBody of(ReviewExercise.ReviewFile f) {
			return new FileBody(f.path(), f.language(), f.added(), f.additions(), f.deletions(), f.lineCount(),
					f.lines().stream().map(LineBody::of).toList());
		}

	}

	/** Deliberately without the issues, nor how many there are. */
	record DetailResponse(String slug, String level, String topic, int minutes, Text title,
			ReviewExercise.PullRequest pr, List<FileBody> files, int attempts, int best) {

		static DetailResponse of(ReviewPrService.Listed l) {
			ReviewExercise e = l.exercise();
			return new DetailResponse(e.slug(), e.level().name(), e.topic(), e.minutes(), e.title(), e.pr(),
					e.files().stream().map(FileBody::of).toList(), l.progress().attempts(), l.progress().best());
		}

	}

	record MarkBody(String file, Integer from, Integer to, String category, String note) {

		ReviewGrader.Mark toMark() {
			if (file == null || from == null) {
				throw new InvalidInputException("file and from are required");
			}
			ReviewCategory c = ReviewCategory.fromKey(category)
				.orElseThrow(() -> new InvalidInputException("category is BUG|SECURITY|PERFORMANCE|DESIGN|NIT"));
			String trimmed = note == null || note.isBlank() ? null : note.strip();
			return new ReviewGrader.Mark(file, from, to == null ? from : to, c, trimmed);
		}

	}

	/** @param decision APPROVE | REQUEST_CHANGES (optional) @param summary the review's overall comment (optional) */
	record SubmitBody(List<MarkBody> marks, String decision, String summary) {
	}

	record IssueBody(String id, String category, List<String> categories, String severity, String status, Integer mark,
			String yourCategory, List<ReviewExercise.Location> locations, Text title, Text explanation, String fixFile,
			String fix, List<ReviewExercise.RelatedQuestion> related) {

		static IssueBody of(ReviewGrader.IssueOutcome o) {
			ReviewExercise.PlantedIssue i = o.issue();
			return new IssueBody(i.id(), i.category().name(), i.categories().stream().map(Enum::name).toList(),
					i.severity().name(), o.status().name(), o.mark(), o.yourCategory() == null ? null : o.yourCategory().name(),
					i.locations(), i.title(), i.explanation(), i.fixFile(), i.fix(), i.related());
		}

	}

	/** {@code why}: why the lines of a false alarm are fine, when the exercise explains them. */
	record MarkVerdictBody(int index, String verdict, String issueId, Text why) {
	}

	/**
	 * @param expectedDecision REQUEST_CHANGES when the PR has a HIGH issue, else null
	 * @param seniorReview the model review of the whole PR, only ever sent with a graded result
	 */
	record GradedResponse(int score, int found, int partial, int missed, int falsePositives, int attempts, int best,
			List<IssueBody> issues, List<MarkVerdictBody> marks, String decision, String expectedDecision,
			int decisionPenalty, Text seniorReview) {

		static GradedResponse of(ReviewPrService.Graded g) {
			ReviewGrader.Result r = g.result();
			return new GradedResponse(r.score(), r.found(), r.partial(), r.missed(), r.falsePositives(),
					g.progress().attempts(), g.progress().best(), r.issues().stream().map(IssueBody::of).toList(),
					r.marks()
						.stream()
						.map(m -> new MarkVerdictBody(m.index(), m.verdict().name(), m.issueId(), m.why()))
						.toList(),
					r.decision() == null ? null : r.decision().name(),
					r.expectedDecision() == null ? null : r.expectedDecision().name(), r.decisionPenalty(),
					g.exercise().seniorReview());
		}

	}

}
