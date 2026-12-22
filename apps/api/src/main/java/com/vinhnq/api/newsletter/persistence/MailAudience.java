package com.vinhnq.api.newsletter.persistence;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who may get study and marketing mail: the one definition campaigns, starter mails, the review reminder, the
 * re-engagement mail, the weekly digest and the trial-expiry offer all share.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailAudience {

	/**
	 * Active, proven email, never opted out ({@code u} = app_user). Owner decisions 16/12/2026 (campaigns) and
	 * 22/12/2026 (study mail too): mail goes to every member who did not say no, not only to those who gave consent. The
	 * one-click unsubscribe in every mail, one mail a day and the monthly offer cap keep it bearable.
	 */
	static final String REACHABLE = """
			u.status = 'ACTIVE' and u.email is not null
			and u.marketing_opt_out_at is null
			and (u.google_sub is not null
			     or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			     or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			""";

	/** No study or marketing mail yet on {@code :today}; saves a run from picking members the daily rule refuses. */
	static final String NOT_MAILED_TODAY = """
			not exists (select 1 from member_mail_day md where md.user_id = u.id and md.day = :today)
			""";

	private final JdbcClient jdbc;

	public boolean reaches(long userId) {
		return jdbc.sql("select exists (select 1 from app_user u where u.id = :u and " + REACHABLE + ")")
			.param("u", userId)
			.query(Boolean.class)
			.single();
	}

}
