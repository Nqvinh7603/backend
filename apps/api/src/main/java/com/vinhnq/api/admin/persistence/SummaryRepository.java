package com.vinhnq.api.admin.persistence;

import com.vinhnq.api.admin.domain.SummaryCounts;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The overview numbers in one round trip. Each count rides a (partial) index: payment_order_status_ix,
 * pro_request_status_ix, comment_moderation_ix, pro_alert_open_ix, contribution_status_created_ix,
 * app_user_created_ix, entitlement_user_ix, bug_report_new_ix. Read straight from the tables so this feature depends on no other.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SummaryRepository {

	private final JdbcClient jdbc;

	public SummaryCounts counts() {
		return jdbc.sql("""
				select
				  (select count(*) from payment_order where status = 'PAID_CLAIMED') as payments_claimed,
				  (select count(*) from pro_request where status = 'PENDING') as pro_requests_pending,
				  (select count(*) from comment where report_count > 0 and status <> 'DELETED') as comments_reported,
				  (select count(*) from pro_alert where acknowledged_at is null) as alerts_open,
				  (select count(*) from contribution where status = 'PENDING') as contributions_pending,
				  (select count(*) from app_user) as users_total,
				  (select count(*) from app_user where created_at >= now() - interval '7 days') as users_new_7d,
				  (select count(distinct user_id) from entitlement
				     where revoked_at is null and starts_at <= now() and (expires_at is null or expires_at > now())) as pro_active,
				  (select coalesce(sum(amount_vnd), 0) from payment_order
				     where status = 'CONFIRMED'
				       and confirmed_at >= date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh')
				    as revenue_month_vnd,
				  (select count(*) from user_presence where last_seen_at > now() - interval '2 minutes') as users_online,
				  (select count(*) from bug_report where status = 'NEW') as bug_reports_new
				""")
			.query((rs, n) -> new SummaryCounts(rs.getLong("payments_claimed"), rs.getLong("pro_requests_pending"),
					rs.getLong("comments_reported"), rs.getLong("alerts_open"), rs.getLong("contributions_pending"),
					rs.getLong("users_total"), rs.getLong("users_new_7d"), rs.getLong("pro_active"),
					rs.getLong("revenue_month_vnd"), rs.getLong("users_online"), rs.getLong("bug_reports_new")))
			.single();
	}

}
