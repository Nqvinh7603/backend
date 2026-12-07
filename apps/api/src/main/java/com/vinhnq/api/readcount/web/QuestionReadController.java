package com.vinhnq.api.readcount.web;

import com.vinhnq.api.readcount.application.QuestionReadService;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Question reads", description = "A signed-in member read an interview question (beacon from the question page)")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class QuestionReadController {

	static final String PATH = "/api/me/question-reads";

	private final QuestionReadService reads;

	/** @param question {@code <topic>/<slug>} */
	record Beacon(String question) {
	}

	@Operation(summary = "Record that the member read a question today (always 204, even when dropped)")
	@PostMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void read(@AuthenticationPrincipal SessionUser principal, @RequestBody Beacon body, HttpServletRequest request) {
		reads.record(principal.id(), body.question(), request.getHeader(HttpHeaders.USER_AGENT), Instant.now());
	}

}
