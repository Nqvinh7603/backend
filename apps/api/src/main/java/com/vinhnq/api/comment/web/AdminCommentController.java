package com.vinhnq.api.comment.web;

import com.vinhnq.api.comment.application.CommentModerationService;
import com.vinhnq.api.comment.domain.Comment;
import com.vinhnq.api.comment.domain.CommentBan;
import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.ModerationFilter;
import com.vinhnq.api.comment.domain.ModerationItem;
import com.vinhnq.api.comment.domain.ReportReason;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** comments.moderate; rank rules (only authors ranked below you) are checked in the service. */
@RestController
@Tag(name = "Admin: comments", description = "Reported comments and comment bans")
@RequestMapping("/api/admin")
@PreAuthorize("hasAuthority('PERM_comments.moderate')")
class AdminCommentController {

	private final CommentModerationService moderation;

	private final CurrentUser currentUser;

	AdminCommentController(CommentModerationService moderation, CurrentUser currentUser) {
		this.moderation = moderation;
		this.currentUser = currentUser;
	}

	record ModerationAuthor(long id, String name, String email, String avatarUrl, int rank, boolean banned) {
	}

	record ModerationResponse(long id, String target, Long parentId, ModerationAuthor author, String body,
			CommentStatus status, int reportCount, List<ReportReason> reasons, List<String> notes, Instant createdAt,
			Instant editedAt) {

		static ModerationResponse from(ModerationItem item) {
			Comment c = item.comment();
			return new ModerationResponse(c.id(), c.target().wire(), c.parentId(),
					new ModerationAuthor(c.author().id(), c.author().name(), item.authorEmail(), c.author().avatarUrl(),
							item.authorRank(), item.authorBanned()),
					c.body(), c.status(), c.reportCount(), item.reasons(), item.notes(), c.createdAt(), c.editedAt());
		}

	}

	record Page<T>(List<T> items, String nextCursor) {
	}

	record BanRequest(@Size(max = 500) String reason) {
	}

	record StatusResponse(long id, CommentStatus status) {
	}

	@GetMapping("/comments")
	Page<ModerationResponse> queue(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "REPORTED") ModerationFilter filter,
			@RequestParam(required = false) Long cursor) {
		var page = moderation.queue(currentUser.actor(principal), filter, cursor);
		return new Page<>(page.items().stream().map(ModerationResponse::from).toList(), page.nextCursor());
	}

	@PostMapping("/comments/{id}/restore")
	StatusResponse restore(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		Comment comment = moderation.restore(currentUser.actor(principal), id);
		return new StatusResponse(comment.id(), comment.status());
	}

	@DeleteMapping("/comments/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		moderation.delete(currentUser.actor(principal), id);
	}

	@GetMapping("/comment-bans")
	Page<CommentBan> bans(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String cursor) {
		var page = moderation.bans(currentUser.actor(principal), cursor);
		return new Page<>(page.items(), page.nextCursor());
	}

	@PutMapping("/comment-bans/{userId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void ban(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId,
			@Valid @RequestBody(required = false) BanRequest body) {
		moderation.ban(currentUser.actor(principal), userId, body == null ? null : body.reason());
	}

	@DeleteMapping("/comment-bans/{userId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void unban(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId) {
		moderation.unban(currentUser.actor(principal), userId);
	}

}
