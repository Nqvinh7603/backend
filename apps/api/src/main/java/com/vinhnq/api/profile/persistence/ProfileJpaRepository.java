package com.vinhnq.api.profile.persistence;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface ProfileJpaRepository extends Repository<ProfileStatsEntity, Long> {

	/** {username, profile_public, leaderboard_hidden}. */
	@Query(nativeQuery = true,
			value = "select username, profile_public, leaderboard_hidden from app_user where id = :userId")
	List<Object[]> settings(long userId);

	@Query(nativeQuery = true,
			value = "select exists (select 1 from app_user where username = :username and id <> :userId)")
	boolean usernameTakenByOther(String username, long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true,
			value = """
					update app_user set username = :username, profile_public = :isPublic, leaderboard_hidden = :hidden
					where id = :userId""")
	int updateSettings(long userId, String username, boolean isPublic, boolean hidden);

	/** {id, username, name, avatar_url, created_at} of an active, public profile. */
	@Query(nativeQuery = true, value = """
			select id, username, name, avatar_url, created_at from app_user
			where username = :username and profile_public and status = 'ACTIVE'
			""")
	List<Object[]> publicOwner(String username);

	/**
	 * Keyset over active members whose stats need recomputing: never computed, progress changed since, progress saved
	 * within the week window (the weekly numbers move with the clock), or a public profile (its page shows them).
	 */
	@Query(nativeQuery = true, value = """
			select p.user_id from user_progress p
			join app_user u on u.id = p.user_id
			left join profile_stats s on s.user_id = p.user_id
			where u.status = 'ACTIVE' and p.user_id > :after
			  and (s.user_id is null or s.progress_version <> p.version or p.updated_at >= :since or u.profile_public)
			order by p.user_id
			limit :limit
			""")
	List<Long> staleUserIds(long after, Instant since, int limit);

	/** {progress_version, computed_at, streak, longest, active week, questions, questions week, vocab, posts, activity, last day}. */
	@Query(nativeQuery = true, value = """
			select progress_version, computed_at, streak, longest_streak, active_days_week, questions_learned,
			       questions_week, vocab_learned, cast(posts_read as text), cast(activity as text), last_active_day
			from profile_stats where user_id = :userId
			""")
	List<Object[]> stats(long userId);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into profile_stats (user_id, progress_version, streak, longest_streak, active_days_week,
			  questions_learned, questions_week, vocab_learned, posts_read, activity, last_active_day, computed_at)
			values (:userId, :version, :streak, :longest, :activeWeek, :questions, :questionsWeek, :vocab,
			  cast(:posts as jsonb), cast(:activity as jsonb), :lastDay, now())
			on conflict (user_id) do update set progress_version = excluded.progress_version,
			  streak = excluded.streak, longest_streak = excluded.longest_streak,
			  active_days_week = excluded.active_days_week, questions_learned = excluded.questions_learned,
			  questions_week = excluded.questions_week, vocab_learned = excluded.vocab_learned,
			  posts_read = excluded.posts_read, activity = excluded.activity,
			  last_active_day = excluded.last_active_day, computed_at = excluded.computed_at
			""")
	int upsertStats(long userId, long version, int streak, int longest, int activeWeek, int questions,
			int questionsWeek, int vocab, String posts, String activity, LocalDate lastDay);

	/** Stats of disabled accounts are dropped by the job. */
	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			delete from profile_stats s using app_user u where u.id = s.user_id and u.status <> 'ACTIVE'
			""")
	int deleteStatsOfDisabled();

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = "delete from leaderboard_entry")
	int clearLeaderboard();

	/**
	 * One board, ranked in SQL; value 0 is not ranked. {@code board} is PERIOD_METRIC. Every active member who did not
	 * hide from the boards; a weekly board only counts progress saved since {@code since} (older stats are not
	 * recomputed, so their weekly numbers are stale).
	 */
	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into leaderboard_entry (period, metric, position, rank, user_id, value, computed_at)
			select :period, :metric, row_number() over (order by v.value desc, v.user_id),
			       rank() over (order by v.value desc), v.user_id, v.value, :at
			from (
			  select s.user_id, case :board
			      when 'WEEK_STREAK' then s.active_days_week
			      when 'WEEK_QUESTIONS' then s.questions_week
			      when 'ALL_STREAK' then s.longest_streak
			      else s.questions_learned end as value
			  from profile_stats s
			  join app_user u on u.id = s.user_id
			  join user_progress p on p.user_id = s.user_id
			  where u.status = 'ACTIVE' and not u.leaderboard_hidden
			    and not exists (select 1 from role r where r.id = u.role_id and r.key in ('OWNER', 'ADMIN'))
			    and (:period = 'ALL' or p.updated_at >= :since)
			) v
			where v.value > 0
			order by v.value desc, v.user_id
			limit :max
			""")
	int insertBoard(String period, String metric, String board, Instant at, Instant since, int max);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = "delete from leaderboard_entry where user_id = :userId")
	int removeFromLeaderboard(long userId);

	/**
	 * {position, rank, user_id, username, name, avatar_url, profile_public, value}; skips accounts that hid or were
	 * disabled since the snapshot. Names are read live, so a profile that went private drops its link and full name at
	 * once (LeaderboardService#row then shows the short name and avatar; only an empty name falls back to the alias).
	 */
	@Query(nativeQuery = true, value = """
			select e.position, e.rank, u.id, u.username, u.name, u.avatar_url, u.profile_public, e.value
			from leaderboard_entry e join app_user u on u.id = e.user_id
			where e.period = :period and e.metric = :metric and e.position > :after
			  and u.status = 'ACTIVE' and not u.leaderboard_hidden
			  and not exists (select 1 from role r where r.id = u.role_id and r.key in ('OWNER', 'ADMIN'))
			order by e.position
			limit :limit
			""")
	List<Object[]> board(String period, String metric, int after, int limit);

	/** {period, metric, position, rank, value} of one member on every board (leaderboard_entry_user_ix). */
	@Query(nativeQuery = true, value = """
			select period, metric, position, rank, value from leaderboard_entry where user_id = :userId
			""")
	List<Object[]> entriesOf(long userId);

	/** Hide from every board and dismiss the notice (the "Ẩn tôi" action). */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update app_user set leaderboard_hidden = true,
			  leaderboard_notice_dismissed_at = coalesce(leaderboard_notice_dismissed_at, now())
			where id = :userId""")
	int hideAndDismiss(long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update app_user set leaderboard_notice_dismissed_at = coalesce(leaderboard_notice_dismissed_at, now())
			where id = :userId""")
	int dismissNotice(long userId);

	/** Not staff (OWNER, ADMIN): staff never appear on a board. */
	@Query(nativeQuery = true, value = """
			select not exists (select 1 from role r where r.id = u.role_id and r.key in ('OWNER', 'ADMIN'))
			from app_user u where u.id = :userId""")
	boolean notStaff(long userId);

	@Query(nativeQuery = true,
			value = "select leaderboard_notice_dismissed_at is not null from app_user where id = :userId")
	boolean noticeDismissed(long userId);

	@Query(nativeQuery = true, value = "select max(computed_at) from leaderboard_entry")
	List<Object> lastComputedAt();

}
