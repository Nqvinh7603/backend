package com.vinhnq.api.admin.persistence;

import com.vinhnq.api.admin.domain.EmailOverview;
import com.vinhnq.api.admin.domain.MailLog;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Numbers of the admin Email screen, read straight from {@code mail_outbox} (kept 40 days), {@code reengage_mail},
 * {@code review_reminder_sent} and the consent columns of {@code app_user}, so this feature depends on no other module's
 * internals. The outbox holds a few thousand rows at most (provider limit 3,000 a month), so plain scans are fine.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class EmailStatsRepository {

	private final JdbcClient jdbc;

	/** Mails sent in {@code [from, to)}, split by kind. */
	public EmailOverview.Usage usage(Instant from, Instant to, Collection<String> marketingKinds) {
		return jdbc.sql("""
				select count(*) filter (where kind in (:marketing)) as marketing,
				       count(*) filter (where kind not in (:marketing)) as transactional
				from mail_outbox where status = 'SENT' and sent_at >= :from and sent_at < :to
				""")
			.param("marketing", marketingKinds)
			.param("from", Timestamp.from(from))
			.param("to", Timestamp.from(to))
			.query((rs, n) -> new EmailOverview.Usage(rs.getLong("transactional"), rs.getLong("marketing")))
			.single();
	}

	/** What the bulk daily cap counts: newsletter mails sent, re-engagement and reminders queued, since {@code since}. */
	public long bulkUsedSince(Instant since) {
		return jdbc.sql("""
				select (select count(*) from mail_outbox
				          where campaign_id is not null and status = 'SENT' and sent_at > :since)
				     + (select count(*) from reengage_mail where sent_at > :since)
				     + (select count(*) from review_reminder_sent where sent_at > :since)
				     + (select count(*) from weekly_digest_sent where sent_at > :since)
				     + (select count(*) from starter_mail_sent where sent_at > :since)
				""").param("since", Timestamp.from(since)).query(Long.class).single();
	}

	public long pending() {
		return jdbc.sql("select count(*) from mail_outbox where status = 'PENDING'").query(Long.class).single();
	}

	/** Per {@code kind}: sent since {@code dayStart}, sent and failed since {@code weekAgo}, newest delivery. */
	public Map<String, KindStats> kindStats(Instant dayStart, Instant weekAgo) {
		Map<String, KindStats> stats = new HashMap<>();
		jdbc.sql("""
				select kind,
				       count(*) filter (where status = 'SENT' and sent_at >= :day) as today,
				       count(*) filter (where status = 'SENT' and sent_at >= :week) as week,
				       count(*) filter (where status = 'FAILED' and created_at >= :week) as failed,
				       max(sent_at) as last_sent
				from mail_outbox group by kind
				""")
			.param("day", Timestamp.from(dayStart))
			.param("week", Timestamp.from(weekAgo))
			.query(rs -> {
				stats.put(rs.getString("kind"), new KindStats(rs.getLong("today"), rs.getLong("week"),
						rs.getLong("failed"), instant(rs.getTimestamp("last_sent"))));
			});
		return stats;
	}

	public record KindStats(long today, long week, long failed, Instant lastSent) {
	}

	/** Consent counts; {@code weekStarts} are Vietnam Mondays, oldest first. */
	public EmailOverview.Audience audience(Instant weekAgo, Instant monthAgo, List<LocalDate> weekStarts) {
		long[] counts = jdbc.sql("""
				select count(*) filter (where marketing_consent_at is not null) as consented,
				       count(*) filter (where marketing_opt_out_at is not null) as opted_out,
				       count(*) filter (where marketing_consent_at >= :weekAgo) as new_week,
				       count(*) filter (where status = 'ACTIVE') as active,
				       count(*) filter (where status = 'ACTIVE' and marketing_consent_at is not null) as active_consented
				from app_user
				""")
			.param("weekAgo", Timestamp.from(weekAgo))
			.query((rs, n) -> new long[] { rs.getLong("consented"), rs.getLong("opted_out"), rs.getLong("new_week"),
					rs.getLong("active"), rs.getLong("active_consented") })
			.single();
		double rate = counts[3] == 0 ? 0 : (double) counts[4] / counts[3];
		List<EmailOverview.SourceCount> sources = sources(null);
		List<EmailOverview.SourceCount> sources7d = sources(weekAgo);
		List<EmailOverview.SourceCount> sources30d = sources(monthAgo);
		List<EmailOverview.WeekCount> weekly = jdbc.sql("""
				select w.week_start, count(u.id) as n
				from unnest(cast(:weeks as date[])) as w (week_start)
				left join app_user u
				  on u.marketing_consent_at >= (w.week_start::timestamp at time zone 'Asia/Ho_Chi_Minh')
				 and u.marketing_consent_at < ((w.week_start + 7)::timestamp at time zone 'Asia/Ho_Chi_Minh')
				group by w.week_start order by w.week_start
				""")
			.param("weeks", weekStarts.stream().map(LocalDate::toString).toArray(String[]::new))
			.query((rs, n) -> new EmailOverview.WeekCount(rs.getObject("week_start", LocalDate.class), rs.getLong("n")))
			.list();
		return new EmailOverview.Audience(counts[0], counts[1], counts[2], counts[3], rate, sources, sources7d,
				sources30d, weekly);
	}

	/** Current consents by source, all of them ({@code since} null) or given since {@code since}. */
	private List<EmailOverview.SourceCount> sources(Instant since) {
		return jdbc.sql("""
				select coalesce(marketing_consent_source, 'unknown') as source, count(*) as n
				from app_user where marketing_consent_at >= :since
				group by 1 order by n desc, source
				""")
			.param("since", Timestamp.from(since == null ? Instant.EPOCH : since))
			.query((rs, n) -> new EmailOverview.SourceCount(rs.getString("source"), rs.getLong("n")))
			.list();
	}

	/** Newest first; {@code kinds} / {@code status} null = any. */
	public MailLog.Page log(Collection<String> kinds, String status, int offset, int size) {
		StringBuilder where = new StringBuilder(" where true");
		Map<String, Object> params = new HashMap<>();
		if (kinds != null) {
			where.append(" and kind in (:kinds)");
			params.put("kinds", kinds);
		}
		if (status != null) {
			where.append(" and status = :status");
			params.put("status", status);
		}
		long total = jdbc.sql("select count(*) from mail_outbox" + where).params(params).query(Long.class).single();
		List<MailLog.Entry> items = jdbc.sql("""
				select id, kind, recipient, subject, status, attempts, created_at, sent_at, next_attempt_at,
				       left(last_error, %d) as last_error, campaign_id
				from mail_outbox%s order by id desc limit :size offset :offset
				""".formatted(MailLog.ERROR_PREVIEW, where))
			.params(params)
			.param("size", size)
			.param("offset", offset)
			.query(EmailStatsRepository::entry)
			.list();
		return new MailLog.Page(items, total);
	}

	public Optional<MailLog.Entry> logEntry(long id) {
		return jdbc.sql("""
				select id, kind, recipient, subject, status, attempts, created_at, sent_at, next_attempt_at, last_error,
				       campaign_id
				from mail_outbox where id = ?
				""").param(id).query(EmailStatsRepository::entry).optional();
	}

	private static MailLog.Entry entry(ResultSet rs, int n) throws SQLException {
		Long campaign = rs.getObject("campaign_id", Long.class);
		return new MailLog.Entry(rs.getLong("id"), rs.getString("kind"), MailLog.mask(rs.getString("recipient")),
				rs.getString("subject"), rs.getString("status"), rs.getInt("attempts"),
				instant(rs.getTimestamp("created_at")), instant(rs.getTimestamp("sent_at")),
				instant(rs.getTimestamp("next_attempt_at")), rs.getString("last_error"),
				campaign);
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
