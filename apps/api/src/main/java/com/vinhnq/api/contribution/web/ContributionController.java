package com.vinhnq.api.contribution.web;

import com.vinhnq.api.contribution.application.ContributionService;
import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.ContributionType;
import com.vinhnq.api.contribution.domain.NewContribution;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Any signed-in, active user. */
@RestController
@Tag(name = "Contributions", description = "Reader feedback and suggested questions")
@RequestMapping("/api/contributions")
class ContributionController {

	private final ContributionService contributions;

	private final CurrentUser currentUser;

	ContributionController(ContributionService contributions, CurrentUser currentUser) {
		this.contributions = contributions;
		this.currentUser = currentUser;
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	MyContribution submit(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody SubmitContributionRequest body) {
		return MyContribution.from(contributions.submit(currentUser.of(principal).id(), body.toDomain()));
	}

	@GetMapping("/mine")
	List<MyContribution> mine(@AuthenticationPrincipal SessionUser principal) {
		return contributions.mine(currentUser.of(principal).id()).stream().map(MyContribution::from).toList();
	}

	record SubmitContributionRequest(@NotNull ContributionType type, @Size(max = 200) String postSlug,
			@NotNull @Pattern(regexp = "vi|en") String locale, @NotBlank @Size(max = 200) String title,
			@NotBlank @Size(max = 8000) String body, @Pattern(regexp = "junior|mid|senior") String level,
			@Size(max = 8000) String answer) {

		NewContribution toDomain() {
			return new NewContribution(type, postSlug, locale, title, body, level, answer);
		}

	}

	record MyContribution(UUID id, ContributionType type, String postSlug, String locale, String title, String body,
			String level, String answer, ContributionStatus status, String reviewNote, Instant createdAt,
			Instant reviewedAt) {

		static MyContribution from(Contribution c) {
			return new MyContribution(c.id(), c.type(), c.postSlug(), c.locale(), c.title(), c.body(), c.level(),
					c.answer(), c.status(), c.reviewNote(), c.createdAt(), c.reviewedAt());
		}

	}

}
