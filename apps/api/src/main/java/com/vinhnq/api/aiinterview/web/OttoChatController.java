package com.vinhnq.api.aiinterview.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.aiinterview.application.OttoChatService;
import com.vinhnq.api.aiinterview.domain.OttoPrompt;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * "Hỏi Otto". Behind {@link Flag#ASK_OTTO}: outside its audience 404 (guests 401: the chat shows a sign-in prompt).
 * {@code POST /api/otto/ask} checks everything first (errors are plain ProblemDetails: 429 {@code otto_quota} /
 * {@code ai_rate_limited}, 503 {@code ai_paused} / {@code ai_not_configured}, 400), then streams Server-Sent Events:
 * {@code sources} (title, href, locked: at most 3 strong matches, none for a question about the site itself), {@code delta} ({@code {"t": "..."}}) as text arrives, then {@code done}
 * (outcome, noSource, used, limit). A refused or failed reply ends with {@code done} too, and is not counted; one cut
 * short counts when part of it was shown. One answer at a time per member: asking again before it ends is
 * {@code ai_rate_limited}.
 */
@RestController
@Tag(name = "Ask Otto", description = "Short answers grounded in SteelReed's own interview answers")
@Slf4j
class OttoChatController {

	private static final long STREAM_TIMEOUT_MS = 90_000;

	private final OttoChatService service;

	private final FeatureFlags flags;

	private final ExecutorService streams = Executors.newVirtualThreadPerTaskExecutor();

	OttoChatController(OttoChatService service, FeatureFlags flags) {
		this.service = service;
		this.flags = flags;
	}

	@Operation(summary = "Whether the chat is available, the member's tier and today's questions")
	@GetMapping("/api/otto/status")
	ResponseEntity<StatusBody> status(Authentication authentication) {
		OttoChatService.Status s = service.status(allowed(authentication));
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new StatusBody(s.configured(), s.paused(), s.tier().name(), s.used(), s.limit(), s.maxChars()));
	}

	@Operation(summary = "Ask Otto: the answer streams as Server-Sent Events")
	@PostMapping("/api/otto/ask")
	SseEmitter ask(Authentication authentication, @RequestBody AskBody body, HttpServletResponse response) {
		long userId = allowed(authentication);
		AskBody b = body == null ? new AskBody(null, null, null, null) : body;
		List<OttoPrompt.Turn> history = b.history() == null ? List.of()
				: b.history().stream().filter(t -> t != null).map(t -> new OttoPrompt.Turn(t.role(), t.text())).toList();
		OttoChatService.Prepared prepared = service.prepare(userId, b.lang(), b.question(), history,
				Boolean.TRUE.equals(b.named()));

		response.setHeader("Cache-Control", "no-cache, no-transform");
		response.setHeader("X-Accel-Buffering", "no");
		SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT_MS);
		streams.execute(() -> {
			try {
				send(emitter, "sources", prepared.shown()
					.stream()
					.map(s -> new SourceBody(s.title(), s.href(), s.locked()))
					.toList());
				OttoChatService.Result result = service.answer(prepared, text -> send(emitter, "delta", new DeltaBody(text)));
				send(emitter, "done", new DoneBody(result.outcome().name(), result.noSource(), result.used(), result.limit()));
				emitter.complete();
			}
			catch (RuntimeException e) {
				log.info("Otto stream ended early: {}", e.getClass().getSimpleName());
				emitter.completeWithError(e);
			}
			finally {
				// Also when the reader left before the answer started.
				service.release(prepared);
			}
		});
		return emitter;
	}

	private static void send(SseEmitter emitter, String name, Object data) {
		try {
			emitter.send(SseEmitter.event().name(name).data(data, MediaType.APPLICATION_JSON));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private long allowed(Authentication authentication) {
		if (!flags.isEnabled(Flag.ASK_OTTO, authentication) || authentication == null
				|| !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	record TurnBody(String role, String text) {
	}

	/** {@code named}: this version of the chat says that SteelReed sees the question with the member's name. */
	record AskBody(String lang, String question, List<TurnBody> history, Boolean named) {
	}

	record StatusBody(boolean configured, boolean paused, String tier, int used, int limit, int maxChars) {
	}

	record SourceBody(String title, String href, boolean locked) {
	}

	record DeltaBody(String t) {
	}

	record DoneBody(String outcome, boolean noSource, int used, int limit) {
	}

}
