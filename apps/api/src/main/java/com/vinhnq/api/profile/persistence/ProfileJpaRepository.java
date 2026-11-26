package com.vinhnq.api.profile.persistence;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface ProfileJpaRepository extends Repository<ProfileStatsEntity, Long> {

	/** {username, profile_public}. */
	@Query(nativeQuery = true, value = "select username, profile_public from app_user where id = :userId")
	List<Object[]> settings(long userId);

	@Query(nativeQuery = true,
			value = "select exists (select 1 from app_user where username = :username and id <> :userId)")
	boolean usernameTakenByOther(String username, long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true,
			value = "update app_user set username = :username, profile_public = :isPublic where id = :userId")
	int updateSettings(long userId, String username, boolean isPublic);

	/** {id, username, name, avatar_url, created_at} of an active, public profile. */
	@Query(nativeQuery = true, value = """
			select id, username, name, avatar_url, created_at from app_user
			where username = :username and profile_public and status = 'ACTIVE'
			""")
	List<Object[]> publicOwner(String username);

	/** Keyset over public, active accounts (index app_user_public_profiles_ix). */
	@Query(nativeQuery = true, value = """
			select id from app_user where profile_public and status = 'ACTIVE' and id > :after order by id limit :limit
			""")
	List<Long> publicUserIds(long after, int limit);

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

	/** Stats of accounts that went private or were disabled are dropped by the job. */
	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			delete from profile_stats s using app_user u
			where u.id = s.user_id and not (u.profile_public and u.status = 'ACTIVE')
			""")
	int deleteStatsOfPrivate();

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = "delete from leaderboard_entry")
	int clearLeaderboard();

	/** One board, ranked in SQL; value 0 is not ranked. {@code board} is PERIOD_METRIC. */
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
			  from profile_stats s join app_user u on u.id = s.user_id
			  where u.profile_public and u.status = 'ACTIVE'
			) v
			where v.value > 0
			order by v.value desc, v.user_id
			limit :max
			""")
	int insertBoard(String period, String metric, String board, Instant at, int max);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = "delete from leaderboard_entry where user_id = :userId")
	int removeFromLeaderboard(long userId);

	/** {position, rank, username, name, avatar_url, value, computed_at}; hides accounts that went private since. */
	@Query(nativeQuery = true, value = """
			select e.position, e.rank, u.username, u.name, u.avatar_url, e.value, e.computed_at
			from leaderboard_entry e join app_user u on u.id = e.user_id
			where e.period = :period and e.metric = :metric and e.position > :after
			  and u.profile_public and u.status = 'ACTIVE'
			order by e.position
			limit :limit
			""")
	List<Object[]> board(String period, String metric, int after, int limit);

	@Query(nativeQuery = true, value = "select max(computed_at) from leaderboard_entry")
	List<Object> lastComputedAt();

}
