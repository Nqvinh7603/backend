package com.vinhnq.api.contribution.web;

import com.vinhnq.api.contribution.application.ContributionService;
import com.vinhnq.api.contribution.domain.PublicQuestion;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public: accepted reader questions shown under a post. */
@RestController
@Tag(name = "Contributions", description = "Reader feedback and suggested questions")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class PublicQuestionController {

	private final ContributionService contributions;

	@GetMapping("/api/questions")
	List<PublicQuestion> questions(@RequestParam @NotBlank String postSlug,
			@RequestParam(required = false) @Pattern(regexp = "vi|en") String locale) {
		return contributions.publicQuestions(postSlug, locale);
	}

}
