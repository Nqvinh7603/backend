package com.vinhnq.api.newsletter.persistence;

import java.sql.Date;
import java.sql.Timestamp;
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
	 * Active plain members (no staff role) with a verified email, consent to marketing email and no opt-out, who signed
	 * up in {@code [signupStart, signupEnd)}, never got this mail, and have not studied today: no question read, no
	 * daily challenge, no progress sync and no code run since {@code dayStart}. Keyset by user id.
	 */
	static final String ELIGIBLE = """
			select u.id, u.email, u.locale, o.level
			from app_user u
			join role r on r.id = u.role_id and r.key = 'MEMBER'
			left join onboarding o on o.user_id = u.id
			where u.id > :after
			  and u.status = 'ACTIVE'
			  and u.email is not null
			  and u.marketing_consent_at is not null
			  and u.marketing_opt_out_at is null
			  and (u.google_sub is not null
			       or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null))
			  and u.created_at >= :signupStart and u.created_at < :signupEnd
			  and not exists (select 1 from starter_mail_sent s where s.user_id = u.id and s.mail = :mail)
			  and not exists (select 1 from question_read q where q.user_id = u.id and q.day = :today)
			  and not exists (select 1 from daily_challenge_done c where c.user_id = u.id and c.day = :today)
			  and not exists (select 1 from user_progress p where p.user_id = u.id and p.updated_at >= :dayStart)
			  and not exists (select 1 from code_job j where j.user_id = u.id and j.created_at >= :dayStart)
			order by u.id
			limit :limit
			""";

	private final JdbcClient jdbc;

	/** Serializes senders for the rest of the transaction (two API instances during a blue-green switch). */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('starter-mail'))) l").query(Integer.class).single();
	}

	public List<Candidate> eligible(int mail, LocalDate today, Instant dayStart, Instant signupStart, Instant signupEnd,
			long after, int limit) {
		return jdbc.sql(ELIGIBLE)
			.param("mail", mail)
			.param("today", Date.valueOf(today))
			.param("dayStart", Timestamp.from(dayStart))
			.param("signupStart", Timestamp.from(signupStart))
			.param("signupEnd", Timestamp.from(signupEnd))
			.param("after", after)
			.param("limit", limit)
			.query((rs, n) -> new Candidate(rs.getLong("id"), rs.getString("email"), rs.getString("locale"),
					rs.getString("level")))
			.list();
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

	/** Mails recorded after {@code since} (they count against the daily bulk cap). */
	public long sentSince(Instant since) {
		return jdbc.sql("select count(*) from starter_mail_sent where sent_at > :since")
			.param("since", Timestamp.from(since))
			.query(Long.class)
			.single();
	}

}
