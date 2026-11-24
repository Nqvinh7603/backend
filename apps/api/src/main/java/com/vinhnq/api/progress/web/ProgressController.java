package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.progress.domain.SaveOutcome;
import com.vinhnq.api.user.application.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ProgressController.PATH)
class ProgressController {

	static final String PATH = "/api/progress";

	private final ProgressService progress;

	private final CurrentUser currentUser;

	ProgressController(ProgressService progress, CurrentUser currentUser) {
		this.progress = progress;
		this.currentUser = currentUser;
	}

	@GetMapping
	ProgressResponse get(@AuthenticationPrincipal OAuth2User principal) {
		return ProgressResponse.from(progress.load(currentUser.of(principal).id()));
	}

	/** 200 with the new version, or 409 with the current state so the client can merge and retry. */
	@PutMapping
	ResponseEntity<?> put(@AuthenticationPrincipal OAuth2User principal, @Valid @RequestBody SaveProgressRequest body) {
		long userId = currentUser.of(principal).id();
		return switch (progress.save(userId, body.baseVersion(), body.toDocument())) {
			case SaveOutcome.Saved saved -> ResponseEntity.ok(SavedResponse.from(saved.current()));
			case SaveOutcome.Conflict conflict ->
				ResponseEntity.status(HttpStatus.CONFLICT).body(ConflictResponse.of(conflict.current()));
		};
	}

}
