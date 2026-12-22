package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.shared.domain.VnDay;
import java.sql.Date;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who gets the Day-1 / Day-3 "3 câu hôm nay" mail, and the {@code starter_mail_sent} rows (V50) that keep it to one
 * per member and mail. Reads other modules' tables (onboarding, progress, reads, challenge, code runs) read-only, as
 * plain SQL.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class StarterMailRepository {

	/** @param level junior | middle | senior from the onboarding flow, or null when not answered */
	public record Candidate(long userId, String email, String locale, String level) {
	}

	/**
	 * Plain members (no staff role) {@link MailAudience#REACHABLE study mail reaches}, who signed up in
	 * {@code [signupStart, signupEnd)}, never got this mail, and have not studied since {@code idleSince} (start of the
	 * Vietnam day {@code idleDay}): no question read, no daily challenge, no progress sync, no code run. {@code heldOn}
	 * set: only members whose mail found no room that day. Keyset by user id.
	 */
	static final String ELIGIBLE = """
			select u.id, u.email, u.locale, o.level
			from app_user u
			join role r on r.id = u.role_id and r.key = 'MEMBER'
			left join onboarding o on o.user_id = u.id
			where u.id > :after
			  and %s
			  and u.created_at >= :signupStart and u.created_at < :signupEnd
			  and not exists (select 1 from starter_mail_sent s where s.user_id = u.id and s.mail = :mail)
			  and (cast(:heldOn as date) is null
			       or exists (select 1 from starter_mail_held h
			                  where h.user_id = u.id and h.mail = :mail and h.day = cast(:heldOn as date)))
			  and not exists (select 1 from question_read q where q.user_id = u.id and q.day >= :idleDay)
			  and not exists (select 1 from daily_challenge_done c where c.user_id = u.id and c.day >= :idleDay)
			  and not exists (select 1 from user_progress p where p.user_id = u.id and p.updated_at >= :idleSince)
			  and not exists (select 1 from code_job j where j.user_id = u.id and j.created_at >= :idleSince)
			order by u.id
			limit :limit
			""".formatted(MailAudience.REACHABLE);

	private final JdbcClient jdbc;

	/** Serializes senders for the rest of the transaction (two API instances during a blue-green switch). */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('starter-mail'))) l").query(Integer.class).single();
	}

	/**
	 * @param signupDay the Vietnam day they signed up
	 * @param idleDay not studied since the start of this Vietnam day
	 * @param heldOn only mails held on this day, or null for everyone of {@code signupDay}
	 */
	public List<Candidate> eligible(int mail, LocalDate signupDay, LocalDate idleDay, LocalDate heldOn, long after,
			int limit) {
		return jdbc.sql(ELIGIBLE)
			.param("mail", mail)
			.param("idleDay", Date.valueOf(idleDay))
			.param("idleSince", Timestamp.from(VnDay.startOf(idleDay)))
			.param("heldOn", heldOn == null ? null : Date.valueOf(heldOn), Types.DATE)
			.param("signupStart", Timestamp.from(VnDay.startOf(signupDay)))
			.param("signupEnd", Timestamp.from(VnDay.startOf(signupDay.plusDays(1))))
			.param("after", after)
			.param("limit", limit)
			.query((rs, n) -> new Candidate(rs.getLong("id"), rs.getString("email"), rs.getString("locale"),
					rs.getString("level")))
			.list();
	}

	/** Found no room on {@code day}: may go once more the day after. The first held day stays. */
	public void hold(long userId, int mail, LocalDate day) {
		jdbc.sql("""
				insert into starter_mail_held (user_id, mail, day) values (:u, :m, :d) on conflict do nothing
				""").param("u", userId).param("m", mail).param("d", Date.valueOf(day)).update();
	}

	public int purgeHeldBefore(LocalDate day) {
		return jdbc.sql("delete from starter_mail_held where day < :d").param("d", Date.valueOf(day)).update();
	}

	/** Undoes {@link #claim} when the mail could not be queued after all. */
	public void unclaim(long userId, int mail) {
		jdbc.sql("delete from starter_mail_sent where user_id = :u and mail = :m")
			.param("u", userId)
			.param("m", mail)
			.update();
	}

	/** Card keys in the member's synced progress store ({@code kb-<slug>} for interview questions). */
	public Set<String> cardKeys(long userId) {
		return jdbc.sql("""
				select jsonb_object_keys(data -> 'cards') from user_progress
				where user_id = :u and jsonb_typeof(data -> 'cards') = 'object'
				""").param("u", userId).query(String.class).list().stream().collect(Collectors.toSet());
	}

	/** Records the send; false if this member already got this mail. */
	public boolean claim(long userId, int mail, LocalDate day, String level, Instant at) {
		return jdbc.sql("""
				insert into starter_mail_sent (user_id, mail, day, level, sent_at) values (:u, :m, :d, :level, :at)
				on conflict (user_id, mail) do nothing
				""")
			.param("u", userId)
			.param("m", mail)
			.param("d", Date.valueOf(day))
			.param("level", level)
			.param("at", Timestamp.from(at))
			.update() == 1;
	}

}
