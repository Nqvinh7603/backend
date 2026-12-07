package com.vinhnq.api.account.persistence;

import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The SQL of erasing one account, run in one transaction by the caller. Deleting the app_user row cascades to every
 * per-member table (progress, saved items, boards, code runs, comments, sessions' tokens, Pro entitlements, trials,
 * referral codes...); the statements before it handle what must outlive the account or is keyed by email, not by id.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AccountDeletionRepository {

	/** What an anonymised order's cancel reason says, and the reason of a pending referral the friend deleted. */
	public static final String REASON = "account_deleted";

	private static final String GONE_RECIPIENT = "deleted@invalid";

	private final JdbcClient jdbc;

	/** A comment thread (post or question) whose visible count changes when the member's comments go. */
	public record Thread(String type, String key) {
	}

	/** Locks the account row so two deletions (two tabs) never interleave. @return false when it is already gone */
	public boolean lockUser(long userId) {
		return jdbc.sql("select id from app_user where id = :u for update")
			.param("u", userId)
			.query(Long.class)
			.optional()
			.isPresent();
	}

	/** Threads with a comment of the member, or with a reply to one (replies go with their parent). */
	public List<Thread> commentThreads(long userId) {
		return jdbc.sql("""
				select distinct target_type, target_key from comment
				where author_id = :u or parent_id in (select id from comment where author_id = :u)
				""")
			.param("u", userId)
			.query((rs, n) -> new Thread(rs.getString("target_type"), rs.getString("target_key")))
			.list();
	}

	/**
	 * Orders stay for accounting (code, plan, amount, dates, status) without the buyer. An order that could still be
	 * paid or confirmed (PENDING, PAID_CLAIMED, EXPIRED) is cancelled: nobody is left to credit.
	 * @return orders anonymised
	 */
	public int anonymiseOrders(long userId) {
		return jdbc.sql("""
				update payment_order set
				  cancelled_at = case when status in ('PENDING', 'PAID_CLAIMED', 'EXPIRED') then now() else cancelled_at end,
				  cancel_reason = case when status in ('PENDING', 'PAID_CLAIMED', 'EXPIRED') then :reason else cancel_reason end,
				  status = case when status in ('PENDING', 'PAID_CLAIMED', 'EXPIRED') then 'CANCELLED' else status end,
				  user_id = null
				where user_id = :u
				""")
			.param("u", userId)
			.param("reason", REASON)
			.update();
	}

	/**
	 * The member's row as a referred friend stays (the referrer's rewards still count toward their caps) without the
	 * link; a pending one expires. Rows where the member is the referrer go with the account (cascade).
	 */
	public void detachReferral(long userId) {
		jdbc.sql("""
				update referral set
				  reason = case when status = 'PENDING' then :reason else reason end,
				  status = case when status = 'PENDING' then 'EXPIRED' else status end,
				  referred_user_id = null
				where referred_user_id = :u
				""")
			.param("u", userId)
			.param("reason", REASON)
			.update();
	}

	/**
	 * Audit rows keep action, target and time; the actor link goes with the account (on delete set null). A detail
	 * that quotes the member's email (invites) is replaced, so no address survives in the trail.
	 */
	public int scrubAudit(String email) {
		return jdbc.sql("""
				update audit_log set detail = jsonb_build_object('redacted', :reason)
				where detail is not null and position(lower(:email) in lower(detail::text)) > 0
				""")
			.param("email", email)
			.param("reason", REASON)
			.update();
	}

	/** Rows keyed by the email, not by the account: invites to it, failed-login counters, queued and sent mail. */
	public void eraseByEmail(long userId, String email) {
		jdbc.sql("delete from invite where email = lower(:email) or accepted_by = :u")
			.param("email", email)
			.param("u", userId)
			.update();
		jdbc.sql("delete from login_attempt where lower(email) = lower(:email)").param("email", email).update();
		jdbc.sql("delete from mail_outbox where lower(recipient) = lower(:email) and status = 'PENDING'")
			.param("email", email)
			.update();
		// Sent / failed rows stay (bulk quota and campaign counts read them) but lose the address and the content.
		jdbc.sql("""
				update mail_outbox set recipient = :gone, subject = '', html_body = '', text_body = '', list_unsubscribe = null,
				  last_error = null
				where lower(recipient) = lower(:email)
				""")
			.param("gone", GONE_RECIPIENT)
			.param("email", email)
			.update();
	}

	/** The account row; everything per member cascades (or is set null where staff columns point at it). */
	public boolean deleteUser(long userId) {
		return jdbc.sql("delete from app_user where id = :u").param("u", userId).update() == 1;
	}

	/** Visible comment counts of these threads, recounted after the member's comments are gone. */
	public void recount(List<Thread> threads) {
		for (Thread thread : threads) {
			jdbc.sql("""
					update comment_count set visible = (select count(*) from comment
					  where target_type = :type and target_key = :key and status = 'VISIBLE')
					where target_type = :type and target_key = :key
					""")
				.param("type", thread.type())
				.param("key", thread.key())
				.update();
		}
	}

}
