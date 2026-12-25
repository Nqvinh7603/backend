package com.vinhnq.api.comment.persistence;

import com.vinhnq.api.comment.domain.Author;
import com.vinhnq.api.comment.domain.Comment;
import com.vinhnq.api.comment.domain.CommentBan;
import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.CommentTarget;
import com.vinhnq.api.comment.domain.ModerationFilter;
import com.vinhnq.api.comment.domain.ReportReason;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Repository;

/** Persistence port of the comment feature; every method issues a fixed number of statements (no N+1). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CommentRepository {

	/** Namespace for the per-author advisory lock key (contributions use 0x0C0B...). */
	private static final long LOCK_NAMESPACE = 0x0C0C_0000_0000_0000L;

	private final CommentJpaRepository jpa;

	public Optional<Comment> findById(long id) {
		return jpa.findWithAuthor(id).stream().findFirst().map(CommentRepository::toComment);
	}

	public List<Comment> threadPage(CommentTarget target, Long before, Long viewer, int limit) {
		return toComments(jpa.threadPage(target.type(), target.key(), before, viewer, Limit.of(limit)));
	}

	public List<Comment> replies(long parentId, Long after, Long viewer, int limit) {
		return toComments(jpa.replies(parentId, after, viewer, Limit.of(limit)));
	}

	/** The first {@code perParent} replies of each parent, grouped by parent id, oldest first. */
	public Map<Long, List<Comment>> firstReplies(Collection<Long> parentIds, Long viewer, int perParent) {
		Map<Long, List<Comment>> byParent = new HashMap<>();
		if (parentIds.isEmpty()) {
			return byParent;
		}
		List<Long> ids = jpa.firstReplyIds(parentIds, viewer, perParent);
		if (ids.isEmpty()) {
			return byParent;
		}
		for (Comment reply : toComments(jpa.findAllWithAuthor(ids))) {
			byParent.computeIfAbsent(reply.parentId(), k -> new ArrayList<>()).add(reply);
		}
		return byParent;
	}

	public Map<Long, Integer> replyCounts(Collection<Long> parentIds, Long viewer) {
		Map<Long, Integer> counts = new HashMap<>();
		if (!parentIds.isEmpty()) {
			for (Object[] row : jpa.replyCounts(parentIds, viewer)) {
				counts.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
			}
		}
		return counts;
	}

	public Set<Long> reportedBy(long reporterId, Collection<Long> ids) {
		return ids.isEmpty() ? Set.of() : new HashSet<>(jpa.reportedBy(reporterId, ids));
	}

	public int visibleCount(CommentTarget target) {
		return jpa.visibleCount(target.type().name(), target.key());
	}

	public boolean isBanned(long userId) {
		return jpa.isBanned(userId);
	}

	/** Must run inside a transaction; the lock (shared by every API instance through Postgres) ends at commit. */
	public void lockAuthor(long authorId) {
		jpa.lockAuthor(LOCK_NAMESPACE | authorId);
	}

	public int countSince(long authorId, Instant since) {
		return jpa.countSince(authorId, since);
	}

	public Optional<Instant> lastCreatedAt(long authorId) {
		return jpa.lastCreatedAt(authorId);
	}

	public Optional<Instant> oldestSince(long authorId, Instant since) {
		return jpa.oldestSince(authorId, since);
	}

	public long insert(CommentTarget target, Long parentId, long authorId, String body) {
		return jpa.insert(target.type().name(), target.key(), parentId, authorId, body);
	}

	/** Everyone with a visible comment in one exchange: the top-level comment and its replies. */
	public List<Long> participants(long parentId) {
		return jpa.participants(parentId);
	}

	public void adjustCount(CommentTarget target, int delta) {
		jpa.adjustCount(target.type().name(), target.key(), delta);
	}

	public boolean updateBody(long id, String body) {
		return jpa.updateBody(id, body) == 1;
	}

	/** @return the status before deletion, or empty if it was already deleted */
	public Optional<CommentStatus> markDeleted(long id, long by) {
		return jpa.markDeleted(id, by).map(CommentStatus::valueOf);
	}

	/** @return false if this user already reported the comment */
	public boolean insertReport(long id, long reporterId, ReportReason reason, String note) {
		return jpa.insertReport(id, reporterId, reason.name(), note) == 1;
	}

	/** @return {status before, status after} */
	public CommentStatus[] countReport(long id, int threshold) {
		Object[] row = jpa.countReport(id, threshold).getFirst();
		return new CommentStatus[] { CommentStatus.valueOf((String) row[0]), CommentStatus.valueOf((String) row[1]) };
	}

	public Optional<CommentStatus> restore(long id, long by) {
		return jpa.restore(id, by).map(CommentStatus::valueOf);
	}

	/**
	 * Rows of the moderation queue with author email and rank: {comment, email, rank}. {@code beforePin} (1 = reported)
	 * is only read by {@link ModerationFilter#ALL}, whose order is reported first.
	 */
	public List<QueueRow> moderationPage(ModerationFilter filter, Integer beforePin, Long before, int limit) {
		List<Object[]> rows = switch (filter) {
			case HIDDEN -> jpa.hiddenPage(before, Limit.of(limit));
			case REPORTED -> jpa.reportedPage(before, Limit.of(limit));
			case ALL -> jpa.allPage(before == null ? null : beforePin, before, Limit.of(limit));
		};
		return rows.stream().map(row -> {
			CommentAuthorEntity a = (CommentAuthorEntity) row[1];
			return new QueueRow(toComment(row), a.email, a.rank);
		}).toList();
	}

	public record QueueRow(Comment comment, String authorEmail, int authorRank) {
	}

	public record Report(ReportReason reason, String note) {
	}

	public Map<Long, List<Report>> reportsOf(Collection<Long> ids) {
		Map<Long, List<Report>> byComment = new HashMap<>();
		if (!ids.isEmpty()) {
			for (Object[] row : jpa.reportsOf(ids)) {
				byComment.computeIfAbsent(((Number) row[0]).longValue(), k -> new ArrayList<>())
					.add(new Report(ReportReason.valueOf((String) row[1]), (String) row[2]));
			}
		}
		return byComment;
	}

	public Set<Long> bannedAmong(Collection<Long> userIds) {
		return userIds.isEmpty() ? Set.of() : new HashSet<>(jpa.bannedAmong(userIds));
	}

	public Optional<Integer> rankOf(long userId) {
		return jpa.rankOf(userId);
	}

	public boolean ban(long userId, long by, String reason) {
		return jpa.ban(userId, by, reason) == 1;
	}

	public boolean unban(long userId) {
		return jpa.unban(userId) == 1;
	}

	public List<CommentBan> bans(Instant beforeAt, Long beforeId, int limit) {
		return jpa.bans(beforeAt, beforeId, limit)
			.stream()
			.map(row -> new CommentBan(((Number) row[0]).longValue(), (String) row[1], (String) row[2],
					(String) row[3], row[4] == null ? null : ((Number) row[4]).longValue(), instant(row[5])))
			.toList();
	}

	private static Instant instant(Object value) {
		return switch (value) {
			case Instant i -> i;
			case OffsetDateTime o -> o.toInstant();
			case Timestamp t -> t.toInstant();
			default -> throw new IllegalStateException("Unexpected timestamp " + value);
		};
	}

	private static List<Comment> toComments(List<Object[]> rows) {
		return rows.stream().map(CommentRepository::toComment).toList();
	}

	private static Comment toComment(Object[] row) {
		CommentEntity c = (CommentEntity) row[0];
		CommentAuthorEntity a = (CommentAuthorEntity) row[1];
		Author author = new Author(a.id, Author.firstName(a.name), a.avatarUrl, a.profilePublic ? a.username : null);
		String body = c.status == CommentStatus.DELETED ? null : c.body;
		return new Comment(c.id, new CommentTarget(c.targetType, c.targetKey), c.parentId, author, body, c.status,
				c.reportCount, c.createdAt, c.editedAt);
	}

}
