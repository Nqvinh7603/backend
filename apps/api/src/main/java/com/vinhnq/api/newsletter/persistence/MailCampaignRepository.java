package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.newsletter.domain.AnnouncedPost;
import com.vinhnq.api.newsletter.domain.CampaignAudience;
import com.vinhnq.api.newsletter.domain.CampaignContent;
import com.vinhnq.api.newsletter.domain.CampaignStatus;
import com.vinhnq.api.newsletter.domain.CampaignType;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.user.domain.Subscriber;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@code mail_campaign}: drafts, schedule, sending, results. The audience is plain SQL over {@code app_user} (consent
 * columns), {@code entitlement}, {@code pro_trial_use} and {@code funnel_event}; the results also read
 * {@code landing_daily}, {@code signup_source} and {@code payment_order}. Read-only access to those tables, like the
 * reminders here and the admin reports.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailCampaignRepository {

	private static final String COLUMNS = """
			c.id, c.type, c.status, c.name, c.title, c.content, c.audience, c.sent_by, u.email as sent_by_email,
			c.created_at, c.updated_at, c.scheduled_at, c.started_at, c.finished_at, c.cancelled_at, c.recipients,
			c.sent_count, c.failed_count, c.note, c.post_slug, c.post_url
			""";

	private static final String FROM = " from mail_campaign c left join app_user u on u.id = c.sent_by";

	/**
	 * The fixed rule every campaign recipient meets: active, proven email, never opted out. Owner decision 16/12/2026:
	 * campaigns go to every member who did not say no (before: only members who gave consent, 14 of 188); the
	 * one-click unsubscribe in every mail, the monthly marketing cap per member (not for launch announcements, 18/12)
	 * and the bulk daily cap stay.
	 */
	static final String BASE_AUDIENCE = """
			u.status = 'ACTIVE' and u.email is not null
			and u.marketing_opt_out_at is null
			and (u.google_sub is not null
			     or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			     or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			""";

	private static final String PRO_NOW = """
			exists (select 1 from entitlement e where e.user_id = u.id and e.revoked_at is null
			        and e.starts_at <= now() and (e.expires_at is null or e.expires_at > now()))
			""";

	private final JdbcClient jdbc;

	private final JsonMapper json;

	public long insert(CampaignType type, CampaignStatus status, String name, String title, CampaignContent content,
			CampaignAudience audience, long createdBy) {
		return jdbc.sql("""
				insert into mail_campaign (type, status, name, title, content, audience, sent_by, recipients)
				values (:type, :status, :name, :title, cast(:content as jsonb), cast(:audience as jsonb), :by, 0)
				returning id
				""")
			.param("type", type.name())
			.param("status", status.name())
			.param("name", name)
			.param("title", title)
			.param("content", json.writeValueAsString(content))
			.param("audience", json.writeValueAsString(audience))
			.param("by", createdBy)
			.query(Long.class)
			.single();
	}

	/** Only while DRAFT or SCHEDULED; false otherwise. */
	public boolean update(long id, String name, String title, CampaignContent content, CampaignAudience audience) {
		return jdbc.sql("""
				update mail_campaign set name = :name, title = :title, content = cast(:content as jsonb),
				    audience = cast(:audience as jsonb), updated_at = now()
				where id = :id and status in ('DRAFT', 'SCHEDULED')
				""")
			.param("id", id)
			.param("name", name)
			.param("title", title)
			.param("content", json.writeValueAsString(content))
			.param("audience", json.writeValueAsString(audience))
			.update() == 1;
	}

	public Optional<MailCampaign> find(long id) {
		return jdbc.sql("select " + COLUMNS + FROM + " where c.id = :id").param("id", id).query(this::row).optional();
	}

	/** Row lock for the rest of the transaction (start, cancel, schedule decide on the current status). */
	public Optional<MailCampaign> lock(long id) {
		return jdbc.sql("select " + COLUMNS + FROM + " where c.id = :id for update of c")
			.param("id", id)
			.query(this::row)
			.optional();
	}

	public void setStatus(long id, CampaignStatus status, Instant scheduledAt) {
		jdbc.sql("update mail_campaign set status = :s, scheduled_at = :at, updated_at = now() where id = :id")
			.param("id", id)
			.param("s", status.name())
			.param("at", timestamp(scheduledAt), java.sql.Types.TIMESTAMP)
			.update();
	}

	/**
	 * Claims the post for this campaign (a post is announced once: the unique slug decides, also under concurrent
	 * sends). @return false when another campaign already announced it
	 */
	public boolean claimPost(long id, String slug, String postUrl) {
		try {
			return jdbc.sql("update mail_campaign set post_slug = :slug, post_url = :url where id = :id")
				.param("id", id)
				.param("slug", slug)
				.param("url", postUrl)
				.update() == 1;
		}
		catch (DataIntegrityViolationException e) {
			return false;
		}
	}

	public boolean isAnnounced(String slug) {
		return jdbc.sql("select exists (select 1 from mail_campaign where post_slug = :slug)")
			.param("slug", slug)
			.query(Boolean.class)
			.single();
	}

	public void markSending(long id, String title, int recipients, Instant at) {
		jdbc.sql("""
				update mail_campaign set status = 'SENDING', title = :title, recipients = :n, started_at = :at,
				    scheduled_at = null, updated_at = now()
				where id = :id
				""").param("id", id).param("title", title).param("n", recipients).param("at", Timestamp.from(at)).update();
	}

	public void cancel(long id, String note) {
		jdbc.sql("""
				update mail_campaign set status = 'CANCELLED', cancelled_at = now(), updated_at = now(), note = :note
				where id = :id
				""").param("id", id).param("note", note).update();
	}

	/** Scheduled campaigns now due, oldest first; rows another runner holds are skipped. */
	public List<Long> due(Instant now, int limit) {
		return jdbc.sql("""
				select id from mail_campaign where status = 'SCHEDULED' and scheduled_at <= :now
				order by scheduled_at, id limit :limit for update skip locked
				""").param("now", Timestamp.from(now)).param("limit", limit).query(Long.class).list();
	}

	public List<Long> sendingIds() {
		return jdbc.sql("select id from mail_campaign where status = 'SENDING'").query(Long.class).list();
	}

	public void finish(long id, long sent, long failed) {
		jdbc.sql("""
				update mail_campaign set status = 'SENT', sent_count = :sent, failed_count = :failed, finished_at = now(),
				    updated_at = now()
				where id = :id and status = 'SENDING'
				""").param("id", id).param("sent", sent).param("failed", failed).update();
	}

	/** Frozen counts of a cancelled campaign (what had gone out before it stopped). */
	public void freeze(long id, long sent, long failed) {
		jdbc.sql("update mail_campaign set sent_count = :sent, failed_count = :failed where id = :id")
			.param("id", id)
			.param("sent", sent)
			.param("failed", failed)
			.update();
	}

	public List<AnnouncedPost> announced() {
		return jdbc.sql("""
				select post_slug, id, coalesce(started_at, created_at) as at from mail_campaign
				where post_slug is not null order by created_at desc
				""").query((rs, n) -> new AnnouncedPost(rs.getString("post_slug"), rs.getLong("id"),
				rs.getTimestamp("at").toInstant())).list();
	}

	/** Newest first; {@code type} / {@code status} null = any. */
	public MailCampaign.Page page(CampaignType type, CampaignStatus status, int offset, int size) {
		StringBuilder where = new StringBuilder(" where true");
		Map<String, Object> params = new HashMap<>();
		if (type != null) {
			where.append(" and c.type = :type");
			params.put("type", type.name());
		}
		if (status != null) {
			where.append(" and c.status = :status");
			params.put("status", status.name());
		}
		long total = jdbc.sql("select count(*) from mail_campaign c" + where).params(params).query(Long.class).single();
		List<MailCampaign> items = jdbc
			.sql("select " + COLUMNS + FROM + where + " order by c.created_at desc, c.id desc limit :size offset :offset")
			.params(params)
			.param("size", size)
			.param("offset", offset)
			.query(this::row)
			.list();
		return new MailCampaign.Page(items, total);
	}

	/** Every recipient of a campaign of {@code type} sent now, by id. */
	public List<Subscriber> audience(CampaignType type, CampaignAudience audience) {
		Map<String, Object> params = new HashMap<>();
		return jdbc.sql("select u.id, u.email, u.name, u.locale from app_user u where " + where(type, audience, params)
				+ " order by u.id")
			.params(params)
			.query((rs, n) -> new Subscriber(rs.getLong("id"), rs.getString("email"), rs.getString("name"),
					rs.getString("locale")))
			.list();
	}

	/** Audience size, and how many of them already had {@code cap} marketing mails since {@code monthStart}. */
	public MailCampaign.AudienceCount count(CampaignType type, CampaignAudience audience, Instant monthStart, int cap) {
		Map<String, Object> params = new HashMap<>();
		params.put("monthStart", Timestamp.from(monthStart));
		params.put("cap", cap);
		params.put("uncapped", MarketingCap.UNCAPPED_KIND);
		params.put("capped", !MarketingCap.UNCAPPED_KIND.equals(type.capKind()));
		return jdbc.sql("""
				select count(*) as n,
				       count(*) filter (where :capped and (select count(*) from marketing_send m
				                               where m.user_id = u.id and m.queued_at >= :monthStart
				                                 and m.kind <> :uncapped) >= :cap) as over
				from app_user u where
				""" + where(type, audience, params))
			.params(params)
			.query((rs, n) -> new MailCampaign.AudienceCount(rs.getLong("n"), rs.getLong("over")))
			.single();
	}

	static String where(CampaignType type, CampaignAudience audience, Map<String, Object> params) {
		CampaignAudience a = audience.forType(type);
		StringBuilder where = new StringBuilder(BASE_AUDIENCE);
		if (type == CampaignType.POST) {
			where.append(" and u.notify_new_posts");
		}
		if ("FREE".equals(a.plan())) {
			where.append(" and not ").append(PRO_NOW);
		}
		else if ("PRO".equals(a.plan())) {
			where.append(" and ").append(PRO_NOW);
		}
		if (a.triedPro()) {
			where.append("""
					 and (exists (select 1 from pro_trial_use t where t.user_id = u.id)
					      or exists (select 1 from funnel_event f where f.user_id = u.id and f.event = 'upsell_shown'))
					""");
		}
		if (a.unpaidOrder()) {
			where.append("""
					 and exists (select 1 from payment_order x where x.user_id = u.id
					             and x.status in ('EXPIRED', 'CANCELLED')
					             and x.created_at >= now() - make_interval(days => :unpaidDays)
					             and not exists (select 1 from payment_order c where c.user_id = u.id
					                             and c.status = 'CONFIRMED' and c.created_at > x.created_at))
					""");
			params.put("unpaidDays", CampaignAudience.UNPAID_ORDER_DAYS);
		}
		if (a.signedUpWithinDays() != null) {
			where.append(" and u.created_at >= now() - make_interval(days => :days)");
			params.put("days", a.signedUpWithinDays());
		}
		return where.toString();
	}

	/**
	 * Clicks: visits tagged with the campaign's ref (landing_daily). Sign-ups: accounts whose first source is that
	 * ref. Unsubscribes and paid orders: recipients ({@code marketing_send.campaign_id}) who opted out or paid within 7
	 * days of the start.
	 */
	public MailCampaign.Results results(long id, Instant startedAt) {
		Timestamp from = Timestamp.from(startedAt == null ? Instant.EPOCH : startedAt);
		Timestamp to = Timestamp.from((startedAt == null ? Instant.EPOCH : startedAt).plus(java.time.Duration.ofDays(7)));
		String ref = MailCampaign.ref(id);
		long[] n = jdbc.sql("""
				select
				  (select coalesce(sum(visitors), 0) from landing_daily where source = :ref) as clicks,
				  (select count(*) from signup_source where source = :ref) as signups,
				  (select count(distinct m.user_id) from marketing_send m join app_user u on u.id = m.user_id
				     where m.campaign_id = :id and u.marketing_opt_out_at >= :from and u.marketing_opt_out_at < :to) as unsubs,
				  (select count(*) from payment_order o
				     where o.status = 'CONFIRMED' and o.confirmed_at >= :from and o.confirmed_at < :to
				       and o.user_id in (select m.user_id from marketing_send m where m.campaign_id = :id)) as paid
				""")
			.param("ref", ref)
			.param("id", id)
			.param("from", from)
			.param("to", to)
			.query((rs, r) -> new long[] { rs.getLong("clicks"), rs.getLong("signups"), rs.getLong("unsubs"),
					rs.getLong("paid") })
			.single();
		List<MailCampaign.Failure> failures = jdbc.sql("""
				select left(coalesce(last_error, 'unknown'), 120) as error, count(*) as n from mail_outbox
				where campaign_id = :id and status = 'FAILED' group by 1 order by n desc limit 5
				""").param("id", id).query((rs, r) -> new MailCampaign.Failure(rs.getString("error"), rs.getLong("n"))).list();
		return new MailCampaign.Results(n[0], n[1], n[2], n[3], failures);
	}

	private MailCampaign row(ResultSet rs, int n) throws SQLException {
		CampaignType type = CampaignType.valueOf(rs.getString("type"));
		String content = rs.getString("content");
		String audience = rs.getString("audience");
		return new MailCampaign(rs.getLong("id"), type, CampaignStatus.valueOf(rs.getString("status")),
				rs.getString("name"), rs.getString("title"),
				content == null ? new CampaignContent(Map.of(), null, null) : json.readValue(content, CampaignContent.class),
				audience == null ? CampaignAudience.EVERYONE : json.readValue(audience, CampaignAudience.class),
				rs.getObject("sent_by", Long.class), rs.getString("sent_by_email"), instant(rs, "created_at"),
				instant(rs, "updated_at"), instant(rs, "scheduled_at"), instant(rs, "started_at"),
				instant(rs, "finished_at"), instant(rs, "cancelled_at"), rs.getInt("recipients"),
				0, rs.getInt("sent_count"), rs.getInt("failed_count"), rs.getString("note"), rs.getString("post_slug"),
				rs.getString("post_url"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp t = rs.getTimestamp(column);
		return t == null ? null : t.toInstant();
	}

	private static Timestamp timestamp(Instant at) {
		return at == null ? null : Timestamp.from(at);
	}

}
