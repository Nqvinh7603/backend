package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.mail.domain.MarketingCap;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who gets the one-time re-engagement mail, and the {@code reengage_mail} rows that record it. Reads other modules'
 * tables (activity, Pro, roles, onboarding) read-only, as plain SQL.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReengageRepository {

	/**
	 * @param pendingStep first onboarding step not done ({@code answer|code|simulation}), or null when all are done
	 */
	public record Candidate(long userId, String email, String locale, String pendingStep) {
	}

	/**
	 * Verified, active plain members (no staff role) without Pro now, signed up before {@code cutoff}, never mailed,
	 * with consent to marketing email (not opted out), under this month's marketing cap ({@code monthStart}), and with no activity after {@code cutoff}: no login, no request on a live
	 * session, no progress sync, no code run, no Pro answer or trial use, no funnel event. Oldest accounts first.
	 */
	static final String ELIGIBLE = """
			select u.id, u.email, u.locale,
			       (o.answer_at is not null
			        or exists (select 1 from user_progress p where p.user_id = u.id
			                   and jsonb_typeof(p.data -> 'cards') = 'object' and p.data -> 'cards' <> '{}'::jsonb))
			           as answer_done,
			       (o.code_at is not null or exists (select 1 from code_progress c where c.user_id = u.id and c.runs > 0))
			           as code_done,
			       (o.simulation_at is not null) as simulation_done
			from app_user u
			join role r on r.id = u.role_id and r.key = 'MEMBER'
			left join onboarding o on o.user_id = u.id
			where u.status = 'ACTIVE'
			  and u.email is not null
			  and u.marketing_consent_at is not null
			  and u.marketing_opt_out_at is null
			  and (select count(*) from marketing_send ms where ms.user_id = u.id and ms.queued_at >= :monthStart) < :monthCap
			  and u.created_at <= :cutoff
			  and u.last_login_at <= :cutoff
			  and (u.google_sub is not null
			       or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			       or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			  and not exists (select 1 from reengage_mail m where m.user_id = u.id)
			  and not exists (select 1 from entitlement e where e.user_id = u.id and e.revoked_at is null
			                  and e.starts_at <= :now and (e.expires_at is null or e.expires_at > :now))
			  and not exists (select 1 from spring_session s where s.principal_name = u.id::text
			                  and s.last_access_time > :cutoffMillis)
			  and not exists (select 1 from user_progress p where p.user_id = u.id and p.updated_at > :cutoff)
			  and not exists (select 1 from code_progress c where c.user_id = u.id and c.last_at > :cutoff)
			  and not exists (select 1 from code_job j where j.user_id = u.id and j.created_at > :cutoff)
			  and not exists (select 1 from question_view q where q.user_id = u.id and q.last_at > :cutoff)
			  and not exists (select 1 from pro_trial_use t where t.user_id = u.id and t.first_at > :cutoff)
			  and not exists (select 1 from funnel_event f where f.user_id = u.id and f.created_at > :cutoff
			                  and f.event <> 'reengage_sent')
			order by u.created_at, u.id
			limit :limit
			""";

	private final JdbcClient jdbc;

	/**
	 * Serializes senders for the rest of the transaction (a second API instance during blue-green waits here), so the
	 * hourly cap is counted exactly; the primary key of reengage_mail alone already stops a second mail to anyone.
	 */
	public void lockSender() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('reengage-mail'))) l").query(Integer.class).single();
	}

	public List<Candidate> eligible(Instant now, Instant cutoff, int limit) {
		return jdbc.sql(ELIGIBLE)
			.param("monthStart", Timestamp.from(MarketingCap.monthStart(now)))
			.param("monthCap", MarketingCap.PER_MONTH)
			.param("now", Timestamp.from(now))
			.param("cutoff", Timestamp.from(cutoff))
			.param("cutoffMillis", cutoff.toEpochMilli())
			.param("limit", limit)
			.query((rs, n) -> new Candidate(rs.getLong("id"), rs.getString("email"), rs.getString("locale"),
					!rs.getBoolean("answer_done") ? "answer"
							: !rs.getBoolean("code_done") ? "code" : !rs.getBoolean("simulation_done") ? "simulation" : null))
			.list();
	}

	/** Mails recorded after {@code since}. */
	public long sentSince(Instant since) {
		return jdbc.sql("select count(*) from reengage_mail where sent_at > :since")
			.param("since", Timestamp.from(since))
			.query(Long.class)
			.single();
	}

	/** Undoes {@link #claim} when the mail could not be queued after all (monthly cap reached meanwhile). */
	public void unclaim(long userId) {
		jdbc.sql("delete from reengage_mail where user_id = :u").param("u", userId).update();
	}

	/** Records the send; false if this member already has a row (never mail twice). */
	public boolean claim(long userId, Instant at, String question, String pendingStep) {
		return jdbc.sql("""
				insert into reengage_mail (user_id, sent_at, question, pending_step) values (:u, :at, :q, :step)
				on conflict (user_id) do nothing
				""")
			.param("u", userId)
			.param("at", Timestamp.from(at))
			.param("q", question)
			.param("step", pendingStep == null ? "" : pendingStep)
			.update() == 1;
	}

}
