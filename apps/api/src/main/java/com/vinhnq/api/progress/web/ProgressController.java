package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.progress.domain.SaveOutcome;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Progress", description = "Learning progress sync with optimistic concurrency")
@RequestMapping(ProgressController.PATH)
class ProgressController {

	static final String PATH = "/api/progress";

	private final ProgressService progress;

	private final CurrentUser currentUser;

	ProgressController(ProgressService progress, CurrentUser currentUser) {
		this.progress = progress;
		this.currentUser = currentUser;
	}

	/** 409 body: a ProblemDetail whose {@code current} member is the stored state to merge with. */
	private static ProblemDetail conflictProblem(SaveOutcome.Conflict conflict) {
		ProblemDetail problem = Problems.of(HttpStatus.CONFLICT, "conflict",
				"Progress was saved from another device; merge with current and retry");
		problem.setProperty("current", ProgressResponse.from(conflict.current()));
		return problem;
	}

	@GetMapping
	ProgressResponse get(@AuthenticationPrincipal SessionUser principal) {
		return ProgressResponse.from(progress.load(currentUser.of(principal).id()));
	}

	/** 200 with the new version, or 409 with the current state so the client can merge and retry. */
	@Operation(summary = "Save progress if baseVersion is current, else 409 with the current state")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"baseVersion": 3, "data": {"version": 1, "nodes": {"jvm-gc": "done"}, "reading": {"jvm-gc": {"percent": 80, "at": 1732420000000}}}}""")))
	@PutMapping
	ResponseEntity<?> put(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody SaveProgressRequest body) {
		long userId = currentUser.of(principal).id();
		return switch (progress.save(userId, body.baseVersion(), body.toDocument())) {
			case SaveOutcome.Saved saved -> ResponseEntity.ok(SavedResponse.from(saved.current()));
			case SaveOutcome.Conflict conflict -> ResponseEntity.status(HttpStatus.CONFLICT)
				.contentType(MediaType.APPLICATION_PROBLEM_JSON)
				.body(conflictProblem(conflict));
		};
	}

}
