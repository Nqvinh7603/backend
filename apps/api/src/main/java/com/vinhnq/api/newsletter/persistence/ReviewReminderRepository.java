package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.shared.domain.VnDay;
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
	 * Interview cards ({@code kb-} keys) of the synced progress store due by the end of today (Vietnam), the web app's
	 * {@code isDue}. Members {@link MailAudience#REACHABLE study mail reaches}, with progress synced since
	 * {@code :activeSince}, not mailed today, and with fewer than {@code :maxUnanswered} reminders since they last
	 * studied. Most recent learners first, so a full cap leaves out the ones least likely to come back.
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
			      and (c.value ->> 'due')::numeric < :dueBefore
			) d
			where %s
			  and %s
			  and p.updated_at >= :activeSince
			  and not exists (select 1 from review_reminder_sent r where r.user_id = u.id and r.day = :today)
			  and (select count(*) from review_reminder_sent r
			       where r.user_id = u.id and r.sent_at > p.updated_at) < :maxUnanswered
			  and d.due > 0
			order by p.updated_at desc, u.id
			limit :limit
			""".formatted(MailAudience.REACHABLE, MailAudience.NOT_MAILED_TODAY);

	private final JdbcClient jdbc;

	/** Serializes senders for the rest of the transaction (two API instances during a blue-green switch). */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('review-reminder'))) l")
			.query(Integer.class)
			.single();
	}

	public List<Candidate> due(Instant now, Instant activeSince, int maxUnanswered, int limit) {
		return jdbc.sql(DUE)
			.param("dueBefore", VnDay.dueBefore(now))
			.param("today", Date.valueOf(VnDay.of(now)))
			.param("activeSince", Timestamp.from(activeSince))
			.param("maxUnanswered", maxUnanswered)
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

	/** Undoes {@link #claim} when the mail could not be queued after all. */
	public void unclaim(long userId, LocalDate day) {
		jdbc.sql("delete from review_reminder_sent where user_id = :u and day = :day")
			.param("u", userId)
			.param("day", Date.valueOf(day))
			.update();
	}

	public long sentOn(LocalDate day) {
		return jdbc.sql("select count(*) from review_reminder_sent where day = :day")
			.param("day", Date.valueOf(day))
			.query(Long.class)
			.single();
	}

	/** Old rows the member answered by studying since; unanswered ones stay, or the reminders would start over. */
	public int purgeAnsweredBefore(LocalDate day) {
		return jdbc.sql("""
				delete from review_reminder_sent r using user_progress p
				where p.user_id = r.user_id and r.day < :day and r.sent_at <= p.updated_at
				""").param("day", Date.valueOf(day)).update();
	}

}
