package com.vinhnq.api.newsletter.persistence;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who gets tonight's review reminder, and the {@code review_reminder_sent} rows that keep it to one a day. Reads the
 * progress store ({@code user_progress.data.cards}) read-only, as plain SQL.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReviewReminderRepository {

	/** A member with {@code due} interview cards due now. */
	public record Candidate(long userId, String email, String locale, int due) {
	}

	/**
	 * Same rule as "N câu đến hạn hôm nay" on the Today page (web {@code features/home/today.tsx}): Leitner cards whose
	 * key starts with {@code kb-} (interview questions) and whose {@code due} (epoch millis) is at or before now.
	 * Active, verified members with an email, consent to marketing email and no opt-out, not reminded on {@code day}
	 * yet. Keyset by user id.
	 */
	static final String DUE = """
			select u.id, u.email, u.locale, d.due
			from app_user u
			join user_progress p on p.user_id = u.id and jsonb_typeof(p.data -> 'cards') = 'object'
			cross join lateral (
			    select count(*)::int as due
			    from jsonb_each(p.data -> 'cards') c
			    where left(c.key, 3) = 'kb-'
			      and jsonb_typeof(c.value -> 'due') = 'number'
			      and (c.value ->> 'due')::numeric <= :nowMillis
			) d
			where u.id > :after
			  and u.status = 'ACTIVE'
			  and u.email is not null
			  and u.marketing_consent_at is not null
			  and u.marketing_opt_out_at is null
			  and (u.google_sub is not null
			       or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			       or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			  and not exists (select 1 from review_reminder_sent r where r.user_id = u.id and r.day = :day)
			  and d.due > 0
			order by u.id
			limit :limit
			""";

	private final JdbcClient jdbc;

	/** Serializes senders for the rest of the transaction (two API instances during a blue-green switch). */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('review-reminder'))) l")
			.query(Integer.class)
			.single();
	}

	/** One keyset page: members with id above {@code after}, in id order. */
	public List<Candidate> due(Instant now, LocalDate day, long after, int limit) {
		return jdbc.sql(DUE)
			.param("nowMillis", now.toEpochMilli())
			.param("day", Date.valueOf(day))
			.param("after", after)
			.param("limit", limit)
			.query((rs, n) -> new Candidate(rs.getLong("id"), rs.getString("email"), rs.getString("locale"),
					rs.getInt("due")))
			.list();
	}

	/** Records today's reminder; false if this member already has one for {@code day}. */
	public boolean claim(long userId, LocalDate day, int due, Instant at) {
		return jdbc.sql("""
				insert into review_reminder_sent (user_id, day, due_count, sent_at) values (:u, :day, :due, :at)
				on conflict (user_id, day) do nothing
				""")
			.param("u", userId)
			.param("day", Date.valueOf(day))
			.param("due", due)
			.param("at", Timestamp.from(at))
			.update() == 1;
	}

	/** Reminders recorded after {@code since} (they count against the daily mail cap). */
	public long sentSince(Instant since) {
		return jdbc.sql("select count(*) from review_reminder_sent where sent_at > :since")
			.param("since", Timestamp.from(since))
			.query(Long.class)
			.single();
	}

	public int purgeBefore(LocalDate day) {
		return jdbc.sql("delete from review_reminder_sent where day < :day").param("day", Date.valueOf(day)).update();
	}

}
