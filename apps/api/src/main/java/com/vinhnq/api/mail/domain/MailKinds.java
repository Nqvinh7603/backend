package com.vinhnq.api.mail.domain;

import java.util.Set;

/** Values of {@link MailMessage#kind()}: per-recipient throttling counts messages of one kind. */
public final class MailKinds {

	public static final String VERIFY_EMAIL = "verify_email";

	public static final String RESET_PASSWORD = "reset_password";

	public static final String INVITE = "invite";

	public static final String NEW_POST = "new_post";

	public static final String PRO_REQUEST_ADMIN = "pro_request_admin";

	public static final String PRO_PAYMENT_CLAIMED = "pro_payment_claimed";

	public static final String PRO_DIGEST = "pro_digest";

	public static final String PRO_APPROVED = "pro_approved";

	/** An admin gave Pro directly (gift, compensation, extension): not the reply to a request. */
	public static final String PRO_GRANTED = "pro_granted";

	public static final String PRO_REJECTED = "pro_rejected";

	public static final String PRO_REVOKED = "pro_revoked";

	/** Weekly level test prize: one more month of Pro for the top 3 (09/12/2026). */
	public static final String LEVEL_TEST_PRIZE = "level_test_prize";

	public static final String PRO_EXPIRING = "pro_expiring";

	/**
	 * Marketing (consent only): a never-paying member's free Pro just ended, Pro 3 months at 79k for 48 hours (one per
	 * member, 13/12/2026).
	 */
	public static final String PRO_EXPIRY_OFFER = "pro_expiry_offer";

	/**
	 * Transactional: an unpaid order whose QR the member saw, about 1 hour after the QR and about 4 hours before it
	 * expires (at most two per order, 13/12/2026).
	 */
	public static final String PRO_ORDER_REMINDER = "pro_order_reminder";

	/** Transactional: an admin's one-click "Nhắc đơn" for a PENDING order (one per order, 10/12/2026). */
	public static final String PRO_ORDER_NUDGE = "pro_order_nudge";

	public static final String PRO_PAYMENT_CONFIRMED = "pro_payment_confirmed";

	public static final String REFERRAL_REWARDED = "referral_rewarded";

	/** Transactional: a contributor-program item was accepted and Pro days were added. */
	public static final String CONTRIBUTION_ACCEPTED = "contribution_accepted";

	/** Transactional, to ADMIN_NOTIFY_EMAIL: a new "Góp ý & báo lỗi" report (first of a quiet hour only). */
	public static final String BUG_REPORT_ADMIN = "bug_report_admin";

	public static final String REENGAGE = "reengage";

	/** The evening review reminder: only to members who consented to email, at most one a day. */
	public static final String REVIEW_REMINDER = "review_reminder";

	/** Day 1 and day 3 after sign-up, with consent: three free questions for the member's level. */
	public static final String STARTER_PLAN = "starter_plan";

	/** Transactional, once per member after sign-up: not marketing (no consent check, no monthly cap). */
	public static final String WELCOME = "welcome";

	/** Transactional: the member deleted their own account (sent to the address that account had). */
	public static final String ACCOUNT_DELETED = "account_deleted";

	/** A campaign about the Pro offer running now (voucher in the banner, or the launch promo). */
	public static final String OFFER = "offer";

	/** A free-form campaign (feature launch…): subject, short Markdown body, optional button. */
	public static final String ANNOUNCEMENT = "announcement";

	/** Monday evening: what the member learned last week, streak, cards due, one next step. */
	public static final String WEEKLY_DIGEST = "weekly_digest";

	/** A sample an admin sends to their own address from the admin Email screen ("Gửi thử cho tôi"). */
	public static final String ADMIN_TEST = "admin_test";

	/** Consent-based mail (campaigns, re-engagement, review reminder, weekly digest); every other kind is transactional. */
	public static final Set<String> MARKETING = Set.of(NEW_POST, OFFER, ANNOUNCEMENT, REENGAGE, REVIEW_REMINDER,
			WEEKLY_DIGEST, STARTER_PLAN, PRO_EXPIRY_OFFER);

	private MailKinds() {
	}

}
