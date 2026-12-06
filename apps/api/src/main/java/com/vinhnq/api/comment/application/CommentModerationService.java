package com.vinhnq.api.comment.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.comment.domain.Comment;
import com.vinhnq.api.comment.domain.CommentBan;
import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.CursorPage;
import com.vinhnq.api.comment.domain.ModerationFilter;
import com.vinhnq.api.comment.domain.ModerationItem;
import com.vinhnq.api.comment.domain.ModerationPolicy;
import com.vinhnq.api.comment.persistence.CommentRepository;
import com.vinhnq.api.comment.persistence.CommentRepository.QueueRow;
import com.vinhnq.api.comment.persistence.CommentRepository.Report;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Moderation queue (reported / hidden), restore, delete and comment bans; every decision is audited. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CommentModerationService {

	private static final int PAGE_SIZE = 20;

	private final CommentRepository comments;

	private final CommentService commentService;

	private final AuditService audit;

	/**
	 * {@code cursor}: the id of the last row for REPORTED / HIDDEN; {@code <reported 1|0>:<id>} for ALL, whose order
	 * is reported first.
	 */
	@Transactional(readOnly = true)
	public CursorPage<ModerationItem> queue(Actor actor, ModerationFilter filter, String cursor) {
		RbacPolicy.require(actor, Permission.COMMENTS_MODERATE);
		Integer beforePin = null;
		Long before = null;
		if (cursor != null && !cursor.isBlank()) {
			String[] parts = cursor.strip().split(":", -1);
			try {
				if (filter == ModerationFilter.ALL && parts.length == 2 && (parts[0].equals("0") || parts[0].equals("1"))) {
					beforePin = Integer.parseInt(parts[0]);
					before = Long.parseLong(parts[1]);
				}
				else if (filter != ModerationFilter.ALL && parts.length == 1) {
					before = Long.parseLong(parts[0]);
				}
				else {
					throw new NumberFormatException();
				}
			}
			catch (NumberFormatException bad) {
				throw new InvalidInputException("Invalid cursor");
			}
		}
		CursorPage<QueueRow> page = CursorPage.of(comments.moderationPage(filter, beforePin, before, PAGE_SIZE + 1),
				PAGE_SIZE, row -> filter == ModerationFilter.ALL
						? (row.comment().reportCount() > 0 ? "1:" : "0:") + row.comment().id() : row.comment().id());
		List<Long> ids = page.items().stream().map(row -> row.comment().id()).toList();
		Map<Long, List<Report>> reports = comments.reportsOf(ids);
		Set<Long> banned = comments.bannedAmong(page.items().stream().map(row -> row.comment().author().id()).toList());
		return page.map(row -> {
			List<Report> list = reports.getOrDefault(row.comment().id(), List.of());
			return new ModerationItem(row.comment(), row.authorEmail(), row.authorRank(),
					banned.contains(row.comment().author().id()), list.stream().map(Report::reason).toList(),
					list.stream().map(Report::note).filter(n -> n != null).toList());
		});
	}

	@Transactional
	public Comment restore(Actor actor, long id) {
		Comment comment = require(id);
		checkCanModerate(actor, comment);
		CommentStatus before = comments.restore(id, actor.userId())
			.orElseThrow(() -> new ConflictException("A deleted comment cannot be restored"));
		if (before == CommentStatus.HIDDEN) {
			comments.adjustCount(comment.target(), 1);
		}
		audit.record(actor.userId(), "comment.restore", "comment:" + id, Map.of("from", before));
		return comments.findById(id).orElseThrow();
	}

	@Transactional
	public void delete(Actor actor, long id) {
		Comment comment = require(id);
		checkCanModerate(actor, comment);
		if (comment.status() == CommentStatus.DELETED) {
			return;
		}
		commentService.delete(comment, actor.userId());
		audit.record(actor.userId(), "comment.delete", "comment:" + id,
				Map.of("author", comment.author().id(), "status", comment.status()));
	}

	@Transactional
	public void ban(Actor actor, long userId, String reason) {
		int rank = comments.rankOf(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		ModerationPolicy.checkCanModerate(actor, userId, rank);
		if (comments.ban(userId, actor.userId(), reason == null || reason.isBlank() ? null : reason.strip())) {
			Map<String, Object> detail = new HashMap<>();
			if (reason != null && !reason.isBlank()) {
				detail.put("reason", reason.strip());
			}
			audit.record(actor.userId(), "comment.ban", "user:" + userId, detail);
		}
	}

	@Transactional
	public void unban(Actor actor, long userId) {
		int rank = comments.rankOf(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		ModerationPolicy.checkCanModerate(actor, userId, rank);
		if (comments.unban(userId)) {
			audit.record(actor.userId(), "comment.unban", "user:" + userId, Map.of());
		}
	}

	/** Cursor is {@code <epoch micros>_<user id>} (Postgres keeps microseconds) of the last row. */
	@Transactional(readOnly = true)
	public CursorPage<CommentBan> bans(Actor actor, String cursor) {
		RbacPolicy.require(actor, Permission.COMMENTS_MODERATE);
		Instant beforeAt = null;
		Long beforeId = null;
		if (cursor != null && !cursor.isBlank()) {
			String[] parts = cursor.split("_", 2);
			try {
				long micros = Long.parseLong(parts[0]);
				beforeAt = Instant.ofEpochSecond(Math.floorDiv(micros, 1_000_000L), Math.floorMod(micros, 1_000_000L) * 1000L);
				beforeId = Long.parseLong(parts[1]);
			}
			catch (RuntimeException ex) {
				throw new InvalidInputException("Invalid cursor");
			}
		}
		return CursorPage.of(comments.bans(beforeAt, beforeId, PAGE_SIZE + 1), PAGE_SIZE,
				b -> micros(b.createdAt()) + "_" + b.userId());
	}

	private static long micros(Instant at) {
		return at.getEpochSecond() * 1_000_000L + at.getNano() / 1000;
	}

	private Comment require(long id) {
		return comments.findById(id).orElseThrow(() -> new NotFoundException("No comment " + id));
	}

	private void checkCanModerate(Actor actor, Comment comment) {
		int rank = comments.rankOf(comment.author().id()).orElse(0);
		ModerationPolicy.checkCanModerate(actor, comment.author().id(), rank);
	}

}
