package com.vinhnq.api.challenge.persistence;

import com.vinhnq.api.challenge.domain.Challenge;
import com.vinhnq.api.challenge.domain.ChallengeKind;
import com.vinhnq.api.shared.domain.ShortName;
import com.vinhnq.api.shared.security.MemberAlias;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * daily_challenge (the item of each Vietnam day) and daily_challenge_done (who did it). The ranking reads app_user with
 * the same rule as the learning leaderboard: every active non-staff member who did not hide, by avatar and name (the
 * full name and a link with a public profile and a username, else the short name; the alias only for an empty name).
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ChallengeRepository {

	/** Members who appear on a board (profile module's rule, see ProfileJpaRepository). */
	private static final String LISTED = "u.status = 'ACTIVE' and not u.leaderboard_hidden and "
			+ "not exists (select 1 from role r where r.id = u.role_id and r.key in ('OWNER', 'ADMIN'))";

	/** ... and who appear by name. */
	private static final String NAMED = "u.profile_public and u.username is not null";

	/** Per member over [from, to]: half points, correct days and when the last correct day was reached. */
	private static final String SCORES = """
			select d.user_id,
			       sum(case when d.correct then (case when d.first_correct then 3 else 2 end) else 0 end) as points2,
			       count(*) filter (where d.correct) as days,
			       max(d.correct_at) as last_at
			from daily_challenge_done d
			where d.day between :from and :to
			group by d.user_id
			having count(*) filter (where d.correct) > 0
			""";

	private final JdbcClient jdbc;

	private final MemberAlias aliases;

	public record Stored(LocalDate day, ChallengeKind kind, String item) {
	}

	public Optional<Stored> find(LocalDate day) {
		return jdbc.sql("select day, kind, item from daily_challenge where day = :day")
			.param("day", day)
			.query((rs, n) -> new Stored(rs.getObject("day", Date.class).toLocalDate(),
					ChallengeKind.fromKey(rs.getString("kind")), rs.getString("item")))
			.optional();
	}

	/** First writer wins: a concurrent request that picked the same day keeps the row already there. */
	public void insertIfAbsent(LocalDate day, ChallengeKind kind, String item) {
		jdbc.sql("insert into daily_challenge (day, kind, item) values (:day, :kind, :item) on conflict (day) do nothing")
			.param("day", day)
			.param("kind", kind.key())
			.param("item", item)
			.update();
	}

	/** Items of {@code kind} used on the days in [from, before). */
	public Set<String> usedBetween(ChallengeKind kind, LocalDate from, LocalDate before) {
		return new HashSet<>(jdbc.sql("select item from daily_challenge where kind = :kind and day >= :from and day < :before")
			.param("kind", kind.key())
			.param("from", from)
			.param("before", before)
			.query(String.class)
			.list());
	}

	public record Done(boolean correct, boolean firstCorrect) {
	}

	public Optional<Done> done(long userId, LocalDate day) {
		return jdbc.sql("select correct, first_correct from daily_challenge_done where user_id = :userId and day = :day")
			.param("userId", userId)
			.param("day", day)
			.query((rs, n) -> new Done(rs.getBoolean("correct"), rs.getBoolean("first_correct")))
			.optional();
	}

	/**
	 * Records an attempt. The first one creates the row ({@code first_correct} = its result, never changed after);
	 * later ones only count and can turn the day correct. Idempotent for a correct day.
	 */
	public void recordAttempt(long userId, LocalDate day, ChallengeKind kind, boolean correct, Instant now) {
		jdbc.sql("""
				insert into daily_challenge_done (user_id, day, kind, correct, first_correct, attempts, at, correct_at)
				values (:userId, :day, :kind, :correct, :correct, 1, :now,
				        case when cast(:correct as boolean) then cast(:now as timestamptz) end)
				on conflict (user_id, day) do update set
				    attempts = daily_challenge_done.attempts + 1,
				    correct = daily_challenge_done.correct or excluded.correct,
				    correct_at = coalesce(daily_challenge_done.correct_at, excluded.correct_at)
				""")
			.param("userId", userId)
			.param("day", day)
			.param("kind", kind.key())
			.param("correct", correct)
			.param("now", Timestamp.from(now))
			.update();
	}

	/** Days this member did, newest first, up to {@code today} (enough for any streak worth showing). */
	public List<LocalDate> doneDays(long userId, LocalDate today, int limit) {
		return jdbc.sql("""
				select day from daily_challenge_done where user_id = :userId and day <= :today
				order by day desc limit :limit""")
			.param("userId", userId)
			.param("today", today)
			.param("limit", limit)
			.query((rs, n) -> rs.getObject("day", Date.class).toLocalDate())
			.list();
	}

	/** The top of the week [from, to] among listed members; ties go to who reached the score first. */
	public List<Challenge.RankingRow> ranking(LocalDate from, LocalDate to, int limit) {
		return jdbc.sql("""
				with s as (%s)
				select row_number() over (order by s.points2 desc, s.last_at, s.user_id) as rank,
				       u.id, (%s) as named, u.username, u.name, u.avatar_url, s.points2, s.days
				from s join app_user u on u.id = s.user_id
				where %s
				order by s.points2 desc, s.last_at, s.user_id
				limit :limit
				""".formatted(SCORES, NAMED, LISTED))
			.param("from", from)
			.param("to", to)
			.param("limit", limit)
			.query((rs, n) -> {
				String name = rs.getString("name");
				boolean hasName = name != null && !name.isBlank();
				boolean named = rs.getBoolean("named");
				return new Challenge.RankingRow(rs.getInt("rank"), named ? rs.getString("username") : null,
						!hasName ? null : named ? name : ShortName.of(name), hasName ? rs.getString("avatar_url") : null,
						aliases.of(rs.getLong("id")), rs.getLong("points2") / 2.0, rs.getInt("days"));
			})
			.list();
	}

	/**
	 * This member's week: score, days, whether they are listed, and 1 + listed members ahead of them (whether they
	 * are listed or not, so a private member still sees where they would stand).
	 */
	public Challenge.Standing standing(long userId, LocalDate from, LocalDate to) {
		return jdbc.sql("""
				with s as (%s),
				     me as (select * from s where user_id = :userId)
				select me.points2, me.days,
				       (select %s from app_user u where u.id = :userId) as listed,
				       1 + (select count(*) from s join app_user u on u.id = s.user_id
				            where s.user_id <> :userId and %s
				              and (s.points2 > me.points2 or (s.points2 = me.points2 and s.last_at < me.last_at))) as rank
				from me
				""".formatted(SCORES, LISTED, LISTED))
			.param("from", from)
			.param("to", to)
			.param("userId", userId)
			.query((rs, n) -> new Challenge.Standing(rs.getInt("rank"), rs.getLong("points2") / 2.0, rs.getInt("days"),
					rs.getBoolean("listed"), aliases.of(userId)))
			.optional()
			.orElseGet(() -> new Challenge.Standing(null, 0, 0, listed(userId), aliases.of(userId)));
	}

	private boolean listed(long userId) {
		return Boolean.TRUE.equals(jdbc.sql("select %s from app_user u where u.id = :userId".formatted(LISTED))
			.param("userId", userId)
			.query(Boolean.class)
			.optional()
			.orElse(false));
	}

	/** The stored challenges of the days in [from, to], with how many members did them, newest first. */
	public List<Challenge.Day> days(LocalDate from, LocalDate to) {
		return jdbc.sql("""
				select c.day, c.kind, c.item,
				       (select count(*) from daily_challenge_done d where d.day = c.day) as done,
				       (select count(*) from daily_challenge_done d where d.day = c.day and d.correct) as correct
				from daily_challenge c where c.day between :from and :to order by c.day desc
				""")
			.param("from", from)
			.param("to", to)
			.query((rs, n) -> new Challenge.Day(rs.getObject("day", Date.class).toLocalDate(),
					ChallengeKind.fromKey(rs.getString("kind")), rs.getString("item"), rs.getLong("done"),
					rs.getLong("correct")))
			.list();
	}

}
