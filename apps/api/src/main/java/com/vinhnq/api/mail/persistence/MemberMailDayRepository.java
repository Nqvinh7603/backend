package com.vinhnq.api.mail.persistence;

import com.vinhnq.api.mail.domain.MailKinds;
import java.sql.Date;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** {@code member_mail_day} (V87): the primary key keeps a member to one study / marketing mail a Vietnam day. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MemberMailDayRepository {

	/** Automated mails queued, split by what may use the study reserve. */
	public record Automated(long study, long other) {
	}

	private final JdbcClient jdbc;

	/**
	 * Takes the member's one mail of {@code day}. A campaign row ({@code outboxId}) that already took it (its first
	 * attempt failed) takes it again.
	 *
	 * @return false when another mail has the day
	 */
	public boolean claim(long userId, LocalDate day, String kind, Long outboxId, Instant at) {
		return jdbc.sql("""
				insert into member_mail_day as d (user_id, day, kind, outbox_id, claimed_at)
				values (:u, :day, :kind, :outbox, :at)
				on conflict (user_id, day) do update set claimed_at = excluded.claimed_at
				    where d.outbox_id = excluded.outbox_id
				""")
			.param("u", userId)
			.param("day", Date.valueOf(day))
			.param("kind", kind)
			.param("outbox", outboxId, Types.BIGINT)
			.param("at", Timestamp.from(at))
			.update() == 1;
	}

	public void release(long userId, LocalDate day) {
		jdbc.sql("delete from member_mail_day where user_id = :u and day = :day")
			.param("u", userId)
			.param("day", Date.valueOf(day))
			.update();
	}

	public Automated automatedSince(Instant since) {
		return jdbc.sql("""
				select count(*) filter (where kind in (:study)) as study,
				       count(*) filter (where kind not in (:study)) as other
				from member_mail_day where outbox_id is null and claimed_at > :since
				""")
			.param("study", List.of(MailKinds.STARTER_PLAN, MailKinds.REVIEW_REMINDER))
			.param("since", Timestamp.from(since))
			.query((rs, n) -> new Automated(rs.getLong("study"), rs.getLong("other")))
			.single();
	}

	/** Whether the member still takes mail of this kind: a "no" given after a campaign was queued counts. */
	public boolean accepts(long userId, String kind) {
		return jdbc.sql("""
				select exists (select 1 from app_user where id = :u and marketing_opt_out_at is null
				               and (:kind <> :post or notify_new_posts))
				""")
			.param("u", userId)
			.param("kind", kind)
			.param("post", MailKinds.NEW_POST)
			.query(Boolean.class)
			.single();
	}

	public int purgeBefore(Instant before) {
		return jdbc.sql("delete from member_mail_day where claimed_at < :before")
			.param("before", Timestamp.from(before))
			.update();
	}

}
