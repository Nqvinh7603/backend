package com.vinhnq.api.comment.persistence;

import com.vinhnq.api.comment.domain.TargetType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Every list is a keyset page on id (no OFFSET); rows are {CommentEntity, CommentAuthorEntity}. */
interface CommentJpaRepository extends Repository<CommentEntity, Long> {

	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.id = :id
			""")
	List<Object[]> findWithAuthor(long id);

	/**
	 * Top-level comments of a thread, newest first. Others' hidden and deleted comments only come back while they
	 * still have visible replies (shown as a placeholder); the reader's own hidden comments always do.
	 */
	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.targetType = :type and c.targetKey = :key and c.parentId is null
			  and (:before is null or c.id < :before)
			  and (c.status = com.vinhnq.api.comment.domain.CommentStatus.VISIBLE
			       or (c.status = com.vinhnq.api.comment.domain.CommentStatus.HIDDEN and c.authorId = :viewer)
			       or exists (select 1 from CommentEntity r where r.parentId = c.id
			                  and r.status = com.vinhnq.api.comment.domain.CommentStatus.VISIBLE))
			order by c.id desc
			""")
	List<Object[]> threadPage(TargetType type, String key, Long before, Long viewer, Limit limit);

	/** Replies of one parent, oldest first, after {@code after}. */
	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.parentId = :parentId and (:after is null or c.id > :after)
			  and (c.status = com.vinhnq.api.comment.domain.CommentStatus.VISIBLE
			       or (c.status = com.vinhnq.api.comment.domain.CommentStatus.HIDDEN and c.authorId = :viewer))
			order by c.id
			""")
	List<Object[]> replies(long parentId, Long after, Long viewer, Limit limit);

	/** The first {@code perParent} replies of each parent, in one statement (no query per parent). */
	@Query(nativeQuery = true, value = """
			select id from (
			  select id, row_number() over (partition by parent_id order by id) as n
			  from comment
			  where parent_id in (:parentIds)
			    and (status = 'VISIBLE' or (status = 'HIDDEN' and author_id = :viewer))
			) firsts where n <= :perParent
			""")
	List<Long> firstReplyIds(Collection<Long> parentIds, Long viewer, int perParent);

	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.id in :ids order by c.id
			""")
	List<Object[]> findAllWithAuthor(Collection<Long> ids);

	/** Rows are {parent id, reply count}. */
	@Query(nativeQuery = true, value = """
			select parent_id, count(*) from comment
			where parent_id in (:parentIds)
			  and (status = 'VISIBLE' or (status = 'HIDDEN' and author_id = :viewer))
			group by parent_id
			""")
	List<Object[]> replyCounts(Collection<Long> parentIds, Long viewer);

	@Query(nativeQuery = true, value = """
			select comment_id from comment_report where reporter_id = :reporterId and comment_id in (:ids)
			""")
	List<Long> reportedBy(long reporterId, Collection<Long> ids);

	@Query(nativeQuery = true, value = """
			select coalesce((select visible from comment_count where target_type = :type and target_key = :key), 0)
			""")
	int visibleCount(String type, String key);

	@Query(nativeQuery = true, value = "select exists (select 1 from comment_ban where user_id = :userId)")
	boolean isBanned(long userId);

	/** Serialises the comments of one author for the rest of the transaction (rate-limit check + insert). */
	@Query(nativeQuery = true, value = "select 1 from (select pg_advisory_xact_lock(:key)) as locked")
	int lockAuthor(long key);

	@Query(nativeQuery = true, value = """
			select count(*) from comment where author_id = :authorId and created_at > :since
			""")
	int countSince(long authorId, Instant since);

	@Query(nativeQuery = true, value = """
			select max(created_at) from comment where author_id = :authorId
			""")
	Optional<Instant> lastCreatedAt(long authorId);

	@Query(nativeQuery = true, value = """
			select min(created_at) from (
			  select created_at from comment where author_id = :authorId and created_at > :since
			) recent
			""")
	Optional<Instant> oldestSince(long authorId, Instant since);

	@Query(nativeQuery = true, value = """
			insert into comment (target_type, target_key, parent_id, author_id, body)
			values (:type, :key, :parentId, :authorId, :body)
			returning id
			""")
	long insert(String type, String key, Long parentId, long authorId, String body);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into comment_count (target_type, target_key, visible) values (:type, :key, greatest(:delta, 0))
			on conflict (target_type, target_key) do update set visible = greatest(comment_count.visible + :delta, 0)
			""")
	int adjustCount(String type, String key, int delta);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update comment set body = :body, edited_at = now() where id = :id and status = 'VISIBLE'
			""")
	int updateBody(long id, String body);

	/** @return the previous status, or empty if it was already deleted */
	@Query(nativeQuery = true, value = """
			update comment c set status = 'DELETED', body = '', deleted_at = now(), deleted_by = :by
			from (select id, status from comment where id = :id for update) before
			where c.id = before.id and before.status <> 'DELETED'
			returning before.status
			""")
	Optional<String> markDeleted(long id, long by);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into comment_report (comment_id, reporter_id, reason, note) values (:id, :reporterId, :reason, :note)
			on conflict do nothing
			""")
	int insertReport(long id, long reporterId, String reason, String note);

	/** Counts the report; hides a VISIBLE comment at the threshold. Returns {old status, new status}. */
	@Query(nativeQuery = true, value = """
			update comment c set report_count = c.report_count + 1,
			  status = case when c.status = 'VISIBLE' and c.report_count + 1 >= :threshold then 'HIDDEN' else c.status end,
			  hidden_at = case when c.status = 'VISIBLE' and c.report_count + 1 >= :threshold then now() else c.hidden_at end
			from (select id, status from comment where id = :id for update) before
			where c.id = before.id
			returning before.status, c.status
			""")
	List<Object[]> countReport(long id, int threshold);

	/** A moderator keeps the comment: visible again, the report count starts over (old reports stay as history). */
	@Query(nativeQuery = true, value = """
			update comment c set status = 'VISIBLE', report_count = 0, hidden_at = null, restored_at = now(),
			  restored_by = :by
			from (select id, status from comment where id = :id for update) before
			where c.id = before.id and before.status in ('VISIBLE', 'HIDDEN')
			returning before.status
			""")
	Optional<String> restore(long id, long by);

	/** Moderation queue, newest first; rows are {CommentEntity, CommentAuthorEntity}. */
	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.reportCount > 0 and c.status <> com.vinhnq.api.comment.domain.CommentStatus.DELETED
			  and (:before is null or c.id < :before)
			order by c.id desc
			""")
	List<Object[]> reportedPage(Long before, Limit limit);

	/**
	 * Every comment that is not deleted: reported ones first, then newest first. Keyset (reported, id) after
	 * {@code beforePin, before}.
	 */
	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.status <> com.vinhnq.api.comment.domain.CommentStatus.DELETED
			  and (:before is null
			       or (case when c.reportCount > 0 then 1 else 0 end) < :beforePin
			       or ((case when c.reportCount > 0 then 1 else 0 end) = :beforePin and c.id < :before))
			order by (case when c.reportCount > 0 then 1 else 0 end) desc, c.id desc
			""")
	List<Object[]> allPage(Integer beforePin, Long before, Limit limit);

	@Query("""
			select c, a from CommentEntity c join CommentAuthorEntity a on a.id = c.authorId
			where c.status = com.vinhnq.api.comment.domain.CommentStatus.HIDDEN and (:before is null or c.id < :before)
			order by c.id desc
			""")
	List<Object[]> hiddenPage(Long before, Limit limit);

	/** Rows are {comment id, reason, note}. */
	@Query(nativeQuery = true, value = """
			select comment_id, reason, note from comment_report where comment_id in (:ids) order by created_at
			""")
	List<Object[]> reportsOf(Collection<Long> ids);

	@Query(nativeQuery = true, value = "select user_id from comment_ban where user_id in (:ids)")
	List<Long> bannedAmong(Collection<Long> ids);

	@Query(nativeQuery = true, value = """
			select r.rank from app_user u join role r on r.id = u.role_id where u.id = :userId
			""")
	Optional<Integer> rankOf(long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into comment_ban (user_id, banned_by, reason) values (:userId, :by, :reason)
			on conflict (user_id) do nothing
			""")
	int ban(long userId, long by, String reason);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "delete from comment_ban where user_id = :userId")
	int unban(long userId);

	/** Rows are {user id, name, email, reason, banned by, created at}; keyset on (created_at, user_id) desc. */
	@Query(nativeQuery = true, value = """
			select b.user_id, u.name, u.email, b.reason, b.banned_by, b.created_at
			from comment_ban b join app_user u on u.id = b.user_id
			where (cast(:beforeAt as timestamptz) is null or (b.created_at, b.user_id) < (:beforeAt, :beforeId))
			order by b.created_at desc, b.user_id desc
			limit :limit
			""")
	List<Object[]> bans(Instant beforeAt, Long beforeId, int limit);

	@Query(value = """
			select distinct author_id from comment
			where (id = :parentId or parent_id = :parentId) and status = 'VISIBLE'
			""", nativeQuery = true)
	List<Long> participants(long parentId);

}
