package com.vinhnq.api.comment.application;

import com.vinhnq.api.comment.domain.Comment;
import com.vinhnq.api.comment.domain.CommentBannedException;
import com.vinhnq.api.comment.domain.CommentLimits;
import com.vinhnq.api.comment.domain.CommentPosted;
import com.vinhnq.api.comment.domain.CommentRateLimitedException;
import com.vinhnq.api.comment.domain.CommentRejectedException;
import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.CommentTarget;
import com.vinhnq.api.comment.domain.CursorPage;
import com.vinhnq.api.comment.domain.ReportReason;
import com.vinhnq.api.comment.domain.SignInRequiredException;
import com.vinhnq.api.comment.domain.SpamFilter;
import com.vinhnq.api.comment.domain.ThreadItem;
import com.vinhnq.api.comment.domain.Viewer;
import com.vinhnq.api.comment.persistence.CommentRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Comments under posts and interview questions: published at once, one level of replies, Postgres-backed limits
 * (the same for every API instance), hidden for review at {@link CommentLimits#HIDE_AT_REPORTS} distinct reports.
 */
@Service
public class CommentService {

	private final CommentRepository comments;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	CommentService(CommentRepository comments, ApplicationEventPublisher events) {
		this.comments = comments;
		this.events = events;
		this.clock = Clock.systemUTC();
	}

	public record Thread(CursorPage<ThreadItem> page, int count, Set<Long> reportedByViewer, boolean viewerBanned) {
	}

	public record Replies(CursorPage<Comment> page, Set<Long> reportedByViewer) {
	}

	@Transactional(readOnly = true)
	public Viewer viewer(Long userId) {
		return userId == null ? Viewer.GUEST : new Viewer(userId, comments.isBanned(userId));
	}

	@Transactional(readOnly = true)
	public Thread thread(CommentTarget target, Viewer viewer, Long before) {
		requireReadable(target, viewer);
		int size = CommentLimits.PAGE_SIZE;
		CursorPage<Comment> parents = CursorPage.of(comments.threadPage(target, before, viewer.userId(), size + 1),
				size, Comment::id);
		List<Long> ids = parents.items().stream().map(Comment::id).toList();
		Map<Long, List<Comment>> replies = comments.firstReplies(ids, viewer.userId(), CommentLimits.REPLY_PREVIEW);
		Map<Long, Integer> replyCounts = comments.replyCounts(ids, viewer.userId());
		CursorPage<ThreadItem> page = parents.map(c -> new ThreadItem(c, replies.getOrDefault(c.id(), List.of()),
				replyCounts.getOrDefault(c.id(), 0)));
		Set<Long> reported = Set.of();
		if (viewer.isSignedIn()) {
			List<Long> shown = page.items()
				.stream()
				.flatMap(item -> java.util.stream.Stream.concat(java.util.stream.Stream.of(item.comment()),
						item.replies().stream()))
				.map(Comment::id)
				.toList();
			reported = comments.reportedBy(viewer.userId(), shown);
		}
		return new Thread(page, comments.visibleCount(target), reported, viewer.banned());
	}

	@Transactional(readOnly = true)
	public Replies replies(long parentId, Viewer viewer, Long after) {
		Comment parent = comments.findById(parentId).orElseThrow(() -> new NotFoundException("No comment " + parentId));
		requireReadable(parent.target(), viewer);
		int size = CommentLimits.PAGE_SIZE;
		CursorPage<Comment> page = CursorPage.of(comments.replies(parentId, after, viewer.userId(), size + 1), size,
				Comment::id);
		Set<Long> reported = viewer.isSignedIn()
				? comments.reportedBy(viewer.userId(), page.items().stream().map(Comment::id).toList()) : Set.of();
		return new Replies(page, reported);
	}

	@Transactional(readOnly = true)
	public int count(CommentTarget target, Viewer viewer) {
		requireReadable(target, viewer);
		return comments.visibleCount(target);
	}

	@Transactional
	public Comment post(long authorId, CommentTarget target, Long parentId, String rawBody) {
		String body = clean(rawBody);
		if (comments.isBanned(authorId)) {
			throw new CommentBannedException();
		}
		if (parentId != null) {
			Comment parent = comments.findById(parentId)
				.orElseThrow(() -> new NotFoundException("No comment " + parentId));
			if (parent.isReply()) {
				throw new InvalidInputException("Replies are one level deep: reply to the top-level comment");
			}
			if (!parent.target().equals(target)) {
				throw new InvalidInputException("The parent comment belongs to another thread");
			}
			if (parent.status() != CommentStatus.VISIBLE) {
				throw new ConflictException("This comment no longer takes replies");
			}
		}
		comments.lockAuthor(authorId);
		checkRateLimit(authorId, clock.instant());
		long id = comments.insert(target, parentId, authorId, body);
		comments.adjustCount(target, 1);
		Comment posted = comments.findById(id).orElseThrow();
		events.publishEvent(CommentPosted.of(posted, parentId == null ? List.of() : comments.participants(parentId)));
		return posted;
	}

	@Transactional
	public Comment edit(long authorId, long id, String rawBody) {
		String body = clean(rawBody);
		Comment comment = requireOwn(authorId, id);
		if (comments.isBanned(authorId)) {
			throw new CommentBannedException();
		}
		if (!comment.isEditableAt(clock.instant())) {
			throw new CommentRejectedException("edit_window_closed",
					"Comments can be edited for " + CommentLimits.EDIT_WINDOW.toMinutes() + " minutes after posting");
		}
		comments.updateBody(id, body);
		return comments.findById(id).orElseThrow();
	}

	@Transactional
	public void deleteOwn(long authorId, long id) {
		Comment comment = requireOwn(authorId, id);
		delete(comment, authorId);
	}

	/** Deletes and keeps the visible count right; shared with moderation (joins the caller's transaction). */
	@Transactional
	public void delete(Comment comment, long by) {
		Optional<CommentStatus> before = comments.markDeleted(comment.id(), by);
		if (before.isPresent() && before.get() == CommentStatus.VISIBLE) {
			comments.adjustCount(comment.target(), -1);
		}
	}

	/** @return true if the comment is now hidden for review */
	@Transactional
	public boolean report(long reporterId, long id, ReportReason reason, String note) {
		Comment comment = comments.findById(id).orElseThrow(() -> new NotFoundException("No comment " + id));
		if (comment.author().id() == reporterId) {
			throw new ForbiddenException("You cannot report your own comment");
		}
		if (comment.status() == CommentStatus.DELETED) {
			throw new NotFoundException("No comment " + id);
		}
		if (!comments.insertReport(id, reporterId, reason, note == null || note.isBlank() ? null : note.strip())) {
			return comment.status() == CommentStatus.HIDDEN;
		}
		CommentStatus[] change = comments.countReport(id, CommentLimits.HIDE_AT_REPORTS);
		if (change[0] == CommentStatus.VISIBLE && change[1] == CommentStatus.HIDDEN) {
			comments.adjustCount(comment.target(), -1);
		}
		return change[1] == CommentStatus.HIDDEN;
	}

	private Comment requireOwn(long authorId, long id) {
		Comment comment = comments.findById(id).orElseThrow(() -> new NotFoundException("No comment " + id));
		if (comment.author().id() != authorId) {
			throw new ForbiddenException("You can only change your own comments");
		}
		if (comment.status() == CommentStatus.DELETED) {
			throw new NotFoundException("No comment " + id);
		}
		return comment;
	}

	private void checkRateLimit(long authorId, Instant now) {
		Optional<Instant> last = comments.lastCreatedAt(authorId);
		if (last.isPresent() && last.get().plus(CommentLimits.MIN_INTERVAL).isAfter(now)) {
			throw new CommentRateLimitedException("Wait " + CommentLimits.MIN_INTERVAL.toSeconds()
					+ " seconds between comments", Duration.between(now, last.get().plus(CommentLimits.MIN_INTERVAL)));
		}
		Instant hourAgo = now.minus(Duration.ofHours(1));
		if (comments.countSince(authorId, hourAgo) >= CommentLimits.MAX_PER_HOUR) {
			Instant oldest = comments.oldestSince(authorId, hourAgo).orElse(now);
			throw new CommentRateLimitedException("At most " + CommentLimits.MAX_PER_HOUR + " comments per hour",
					Duration.between(now, oldest.plus(Duration.ofHours(1))));
		}
	}

	private static void requireReadable(CommentTarget target, Viewer viewer) {
		if (target.type().requiresSignIn() && !viewer.isSignedIn()) {
			throw new SignInRequiredException();
		}
	}

	/** Trims, normalises line endings, caps blank lines; rejects empty, too long, too many links and spam. */
	static String clean(String raw) {
		if (raw == null) {
			throw new CommentRejectedException("empty_comment", "A comment cannot be empty");
		}
		String body = raw.replace("\r\n", "\n").replace('\r', '\n').replaceAll("\n{3,}", "\n\n").strip();
		if (body.isEmpty()) {
			throw new CommentRejectedException("empty_comment", "A comment cannot be empty");
		}
		if (body.codePointCount(0, body.length()) > CommentLimits.MAX_LENGTH) {
			throw new CommentRejectedException("comment_too_long",
					"A comment can be at most " + CommentLimits.MAX_LENGTH + " characters");
		}
		SpamFilter.check(body);
		return body;
	}

}
