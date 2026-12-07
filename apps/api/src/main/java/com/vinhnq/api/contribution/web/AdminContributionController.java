package com.vinhnq.api.contribution.web;

import com.vinhnq.api.contribution.application.ContributionService;
import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionSearch;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.ContributionType;
import com.vinhnq.api.contribution.domain.ReviewItem;
import com.vinhnq.api.contribution.domain.SimilarItem;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** EDITOR, ADMIN or OWNER (SecurityConfig). */
@RestController
@Tag(name = "Admin: contributions", description = "Contribution review queue")
@RequestMapping("/api/admin/contributions")
@PreAuthorize("hasAuthority('PERM_contributions.review')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminContributionController {

	private static final int PAGE_SIZE = 20;

	private final ContributionService contributions;

	private final CurrentUser currentUser;

	@GetMapping
	PageResult<AdminContributionResponse> list(@RequestParam(required = false) ContributionStatus status,
			@RequestParam(required = false) ContributionType type,
			@RequestParam(defaultValue = "0") @Min(0) int page) {
		return contributions.search(new ContributionSearch(status, type, page, PAGE_SIZE))
			.map(AdminContributionResponse::from);
	}

	@PatchMapping("/{id}")
	Contribution review(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id,
			@Valid @RequestBody ReviewRequest body) {
		return contributions.review(currentUser.of(principal).id(), id, body.status(), body.note());
	}

	/** Duplicate hints for the review sheet: close titles among questions, posts and other contributions. */
	@GetMapping("/{id}/similar")
	List<SimilarItem> similar(@PathVariable UUID id) {
		return contributions.similar(id);
	}

	/** Which question / post slug an accepted contribution became; blank clears it. */
	@PutMapping("/{id}/content-slug")
	Contribution contentSlug(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id,
			@Valid @RequestBody ContentSlugRequest body) {
		return contributions.setContentSlug(currentUser.of(principal).id(), id, body.slug());
	}

	record ContentSlugRequest(@Size(max = 200) @Pattern(regexp = "|[a-z0-9-]+(/[a-z0-9-]+)?") String slug) {
	}

	record AdminContributionResponse(UUID id, long authorId, String authorName, String authorEmail,
			ContributionType type, String postSlug, String locale, String title, String body, String level,
			String answer, ContributionStatus status, Long reviewerId, String reviewNote, Instant createdAt,
			Instant reviewedAt, boolean program, String topic, String context, String creditName,
			String termsVersion, Instant termsAcceptedAt, String contentSlug, Instant rewardedAt) {

		static AdminContributionResponse from(ReviewItem item) {
			Contribution c = item.contribution();
			return new AdminContributionResponse(c.id(), c.authorId(), item.authorName(), item.authorEmail(),
					c.type(), c.postSlug(), c.locale(), c.title(), c.body(), c.level(), c.answer(), c.status(),
					c.reviewerId(), c.reviewNote(), c.createdAt(), c.reviewedAt(), c.isProgram(), c.topic(),
					c.context(), c.creditName(), c.termsVersion(), c.termsAcceptedAt(), c.contentSlug(),
					c.rewardedAt());
		}

	}

	record ReviewRequest(@NotNull ContributionStatus status, @Size(max = 2000) String note) {
	}

}
