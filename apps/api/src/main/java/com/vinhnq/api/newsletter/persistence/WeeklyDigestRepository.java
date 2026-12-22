package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.shared.domain.VnDay;
import java.sql.Array;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The Monday digest: members who did not opt out, active in the last 30 days, not mailed this week, with what to tell them,
 * read from the synced progress store ({@code user_progress.data}: {@code days} = per-day counters, {@code cards} =
 * Leitner cards) as plain SQL, like the review reminder.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class WeeklyDigestRepository {

	/**
	 * @param learned interview cards learned last week (sum of the {@code cards} day counters, Monday to Sunday)
	 * @param due interview cards due today
	 * @param activeDays days (ISO) with progress in the last 60 days, ascending
	 */
	public record Candidate(long userId, String email, String locale, int learned, int due, List<String> activeDays) {
	}

	static final String CANDIDATES = """
			select u.id, u.email, u.locale,
			  (select coalesce(sum(greatest(0, coalesce(case when jsonb_typeof(d.value -> 'cards') = 'number'
			                                            then floor((d.value ->> 'cards')::numeric) end, 0))), 0)::int
			     from jsonb_each(case when jsonb_typeof(p.data -> 'days') = 'object' then p.data -> 'days' else '{}'::jsonb end) d
			     where d.key >= :weekStart and d.key <= :weekEnd) as learned,
			  (select count(*)::int
			     from jsonb_each(case when jsonb_typeof(p.data -> 'cards') = 'object' then p.data -> 'cards' else '{}'::jsonb end) c
			     where left(c.key, 3) = 'kb-' and jsonb_typeof(c.value -> 'due') = 'number'
			       and (c.value ->> 'due')::numeric < :dueBefore) as due,
			  array(select d.key
			          from jsonb_each(case when jsonb_typeof(p.data -> 'days') = 'object' then p.data -> 'days' else '{}'::jsonb end) d
			          where d.key >= :since and jsonb_typeof(d.value) = 'object' order by d.key) as days
			from app_user u
			join user_progress p on p.user_id = u.id
			where u.id > :after
			  and %s
			  and %s
			  and p.updated_at >= :activeSince
			  and not exists (select 1 from weekly_digest_sent w where w.user_id = u.id and w.week = :week)
			order by u.id
			limit :limit
			""".formatted(MailAudience.REACHABLE, MailAudience.NOT_MAILED_TODAY);

	private final JdbcClient jdbc;

	/** Serializes senders for the rest of the transaction (two API instances during a blue-green switch). */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('weekly-digest'))) l").query(Integer.class).single();
	}

	/** @param week Monday of the current week (Vietnam time): last week is the 7 days before it */
	public List<Candidate> candidates(Instant now, LocalDate week, long after, int limit) {
		return jdbc.sql(CANDIDATES)
			.param("weekStart", week.minusDays(7).toString())
			.param("weekEnd", week.minusDays(1).toString())
			.param("since", week.minusDays(60).toString())
			.param("dueBefore", VnDay.dueBefore(now))
			.param("today", VnDay.of(now))
			.param("activeSince", Timestamp.from(now.minus(java.time.Duration.ofDays(30))))
			.param("week", week)
			.param("after", after)
			.param("limit", limit)
			.query((rs, n) -> {
				Array days = rs.getArray("days");
				List<String> keys = days == null ? List.of() : Arrays.asList((String[]) days.getArray());
				return new Candidate(rs.getLong("id"), rs.getString("email"), rs.getString("locale"),
						rs.getInt("learned"), rs.getInt("due"), keys);
			})
			.list();
	}

	public boolean claim(long userId, LocalDate week, Instant at) {
		return jdbc.sql("""
				insert into weekly_digest_sent (user_id, week, sent_at) values (:u, :week, :at) on conflict do nothing
				""").param("u", userId).param("week", week).param("at", Timestamp.from(at)).update() == 1;
	}

	/** Undoes {@link #claim} when the mail could not be queued after all. */
	public void unclaim(long userId, LocalDate week) {
		jdbc.sql("delete from weekly_digest_sent where user_id = :u and week = :week")
			.param("u", userId)
			.param("week", week)
			.update();
	}

}
