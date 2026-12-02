package com.vinhnq.api.comment.web;

import com.vinhnq.api.comment.application.CommentService;
import com.vinhnq.api.comment.domain.CommentLimits;
import com.vinhnq.api.comment.domain.CommentTarget;
import com.vinhnq.api.comment.domain.ReportReason;
import com.vinhnq.api.comment.domain.TargetType;
import com.vinhnq.api.comment.domain.Viewer;
import com.vinhnq.api.comment.web.CommentResponses.CommentBody;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Reads of post threads are public (and briefly cacheable for guests); question threads need a session like the
 * question pages. Every write needs a session (SecurityConfig: only GETs here are open).
 */
@RestController
@Tag(name = "Comments", description = "Comments under posts and interview questions")
@RequestMapping("/api/comments")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CommentController {

	private static final Duration GUEST_CACHE = Duration.ofSeconds(30);

	private final CommentService comments;

	record ThreadItemBody(CommentBody comment, List<CommentBody> replies, int replyCount) {
	}

	record ThreadResponse(String target, int count, List<ThreadItemBody> items, String nextCursor,
			boolean viewerBanned) {
	}

	record RepliesResponse(List<CommentBody> items, String nextCursor) {
	}

	record CountResponse(String target, int count) {
	}

	record PostCommentRequest(@NotBlank String target, Long parentId,
			@NotNull @Size(max = CommentLimits.MAX_LENGTH * 2) String body) {
	}

	record EditCommentRequest(@NotNull @Size(max = CommentLimits.MAX_LENGTH * 2) String body) {
	}

	record ReportRequest(@NotNull ReportReason reason, @Size(max = 500) String note) {
	}

	record ReportResponse(boolean hidden) {
	}

	/** Newest first, {@value CommentLimits#PAGE_SIZE} top-level comments per page; pass {@code nextCursor} back. */
	@GetMapping
	ThreadResponse thread(@AuthenticationPrincipal SessionUser principal, @RequestParam String target,
			@RequestParam(required = false) Long cursor, HttpServletResponse response) {
		CommentTarget parsed = CommentTarget.parse(target);
		Viewer viewer = comments.viewer(principal == null ? null : principal.id());
		CommentService.Thread thread = comments.thread(parsed, viewer, cursor);
		cacheFor(parsed, viewer, response);
		Instant now = Instant.now();
		Set<Long> reported = thread.reportedByViewer();
		List<ThreadItemBody> items = thread.page()
			.items()
			.stream()
			.map(item -> new ThreadItemBody(CommentBody.of(item.comment(), viewer, reported, now),
					item.replies().stream().map(r -> CommentBody.of(r, viewer, reported, now)).toList(),
					item.replyCount()))
			.toList();
		return new ThreadResponse(parsed.wire(), thread.count(), items, thread.page().nextCursor(),
				thread.viewerBanned());
	}

	/** Oldest first, after {@code cursor}. */
	@GetMapping("/{id}/replies")
	RepliesResponse replies(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestParam(required = false) Long cursor, HttpServletResponse response) {
		Viewer viewer = comments.viewer(principal == null ? null : principal.id());
		CommentService.Replies replies = comments.replies(id, viewer, cursor);
		if (viewer.isSignedIn()) {
			HttpCaching.privateNoStore(response);
		}
		else {
			HttpCaching.publicFor(response, GUEST_CACHE);
		}
		Instant now = Instant.now();
		return new RepliesResponse(replies.page()
			.items()
			.stream()
			.map(c -> CommentBody.of(c, viewer, replies.reportedByViewer(), now))
			.toList(), replies.page().nextCursor());
	}

	@GetMapping("/count")
	CountResponse count(@AuthenticationPrincipal SessionUser principal, @RequestParam String target,
			HttpServletResponse response) {
		CommentTarget parsed = CommentTarget.parse(target);
		Viewer viewer = principal == null ? Viewer.GUEST : new Viewer(principal.id(), false);
		int count = comments.count(parsed, viewer);
		cacheFor(parsed, viewer, response);
		return new CountResponse(parsed.wire(), count);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	CommentBody post(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody PostCommentRequest body) {
		CommentTarget target = CommentTarget.parse(body.target());
		Viewer viewer = new Viewer(principal.id(), false);
		return CommentBody.of(comments.post(principal.id(), target, body.parentId(), body.body()), viewer, Set.of(),
				Instant.now());
	}

	@PatchMapping("/{id}")
	CommentBody edit(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody EditCommentRequest body) {
		return CommentBody.of(comments.edit(principal.id(), id, body.body()), new Viewer(principal.id(), false),
				Set.of(), Instant.now());
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		comments.deleteOwn(principal.id(), id);
	}

	@PostMapping("/{id}/reports")
	ReportResponse report(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody ReportRequest body) {
		return new ReportResponse(comments.report(principal.id(), id, body.reason(), body.note()));
	}

	private static void cacheFor(CommentTarget target, Viewer viewer, HttpServletResponse response) {
		if (viewer.isSignedIn() || target.type() != TargetType.POST) {
			HttpCaching.privateNoStore(response);
		}
		else {
			HttpCaching.publicFor(response, GUEST_CACHE);
		}
	}

}
