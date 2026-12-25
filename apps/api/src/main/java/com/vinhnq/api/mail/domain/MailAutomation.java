package com.vinhnq.api.mail.domain;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * Every kind of mail the site sends, as the admin Email screen lists it. {@link Mode#TOGGLEABLE} ones have an on/off
 * switch (table {@code mail_automation}; no row = {@link #defaultEnabled()}) that their sender checks before queueing;
 * {@link Mode#REQUIRED} ones (sign-in, password reset, account deletion, Pro and payment notices) always go out;
 * {@link Mode#MANUAL} is campaigns, sent by an admin from the Campaigns tab.
 */
public enum MailAutomation {

	WELCOME("welcome", Mode.TOGGLEABLE, true, List.of(MailKinds.WELCOME)),

	REVIEW_REMINDER("review_reminder", Mode.TOGGLEABLE, true, List.of(MailKinds.REVIEW_REMINDER)),

	REENGAGE("reengage", Mode.TOGGLEABLE, true, List.of(MailKinds.REENGAGE)),

	/** Day-1 / Day-3 "3 câu hôm nay" to new members. */
	STARTER_PLAN("starter_plan", Mode.TOGGLEABLE, true, List.of(MailKinds.STARTER_PLAN)),

	/** Off until the owner switches it on. */
	WEEKLY_DIGEST("weekly_digest", Mode.TOGGLEABLE, false, List.of(MailKinds.WEEKLY_DIGEST)),

	PRO_EXPIRING("pro_expiring", Mode.TOGGLEABLE, true, List.of(MailKinds.PRO_EXPIRING)),

	/** Free Pro just ended: the 48-hour Pro 3 months 79k offer, once. */
	PRO_EXPIRY_OFFER("pro_expiry_offer", Mode.TOGGLEABLE, true, List.of(MailKinds.PRO_EXPIRY_OFFER)),

	/** Unpaid Pro order about to expire: transactional (no consent needed), but the owner may pause it. */
	ORDER_REMINDER("order_reminder", Mode.TOGGLEABLE, true, List.of(MailKinds.PRO_ORDER_REMINDER)),

	CONTRIBUTION_ACCEPTED("contribution_accepted", Mode.TOGGLEABLE, true, List.of(MailKinds.CONTRIBUTION_ACCEPTED)),

	/** Owner notice of a new feedback / bug report or mentor request: at most one per quiet hour, each side counted apart. */
	BUG_REPORT("bug_report", Mode.TOGGLEABLE, true, List.of(MailKinds.BUG_REPORT_ADMIN)),

	CAMPAIGNS("campaigns", Mode.MANUAL, true, List.of(MailKinds.NEW_POST, MailKinds.OFFER, MailKinds.ANNOUNCEMENT)),

	PRO("pro", Mode.REQUIRED, true,
			List.of(MailKinds.PRO_APPROVED, MailKinds.PRO_PAYMENT_CONFIRMED, MailKinds.PRO_REJECTED,
					MailKinds.PRO_REVOKED, MailKinds.REFERRAL_REWARDED, MailKinds.PRO_REQUEST_ADMIN,
					MailKinds.PRO_PAYMENT_CLAIMED, MailKinds.PRO_DIGEST, MailKinds.PRO_ORDER_NUDGE)),

	ACCOUNT_DELETED("account_deleted", Mode.REQUIRED, true, List.of(MailKinds.ACCOUNT_DELETED)),

	/** Swearing at Otto: the warning, then the notice that the account is locked. */
	CONDUCT("conduct", Mode.REQUIRED, true, 
			List.of(MailKinds.CONDUCT_REMINDER, MailKinds.CONDUCT_WARNING, MailKinds.CONDUCT_LOCKED)),

	AUTH("auth", Mode.REQUIRED, true, List.of(MailKinds.VERIFY_EMAIL, MailKinds.RESET_PASSWORD, MailKinds.INVITE));

	public enum Mode {

		TOGGLEABLE, MANUAL, REQUIRED

	}

	private final String key;

	private final Mode mode;

	private final boolean defaultEnabled;

	private final List<String> kinds;

	MailAutomation(String key, Mode mode, boolean defaultEnabled, List<String> kinds) {
		this.key = key;
		this.mode = mode;
		this.defaultEnabled = defaultEnabled;
		this.kinds = kinds;
	}

	/** Stable id used by the API and stored in {@code mail_automation.key}. */
	public String key() {
		return key;
	}

	public Mode mode() {
		return mode;
	}

	public boolean toggleable() {
		return mode == Mode.TOGGLEABLE;
	}

	/** State before an admin ever touched the switch. */
	public boolean defaultEnabled() {
		return defaultEnabled;
	}

	/** {@code mail_outbox.kind} values this automation sends. */
	public List<String> kinds() {
		return kinds;
	}

	public boolean marketing() {
		return kinds.stream().allMatch(MailKinds.MARKETING::contains);
	}

	public static Optional<MailAutomation> byKey(String key) {
		return Arrays.stream(values()).filter(a -> a.key.equals(key)).findFirst();
	}

}
