package com.vinhnq.api.notification.domain;

import static com.vinhnq.api.mail.domain.MailKinds.*;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Which mail also rings the bell, and under what. A new mail kind must be added to one of the two (MailNoticesTest). */
public final class MailNotices {

	private static final Map<String, Category> CATEGORIES = categories();

	/** Sign-in links, mail to people without an account, samples, and mail after which there is no account to show it in. */
	static final Set<String> SILENT = Set.of(VERIFY_EMAIL, RESET_PASSWORD, INVITE, ADMIN_TEST, ACCOUNT_DELETED,
			CONDUCT_LOCKED, PRO_DIGEST);

	private MailNotices() {
	}

	/** Empty = this mail does not ring. */
	public static Optional<Category> categoryOf(String kind) {
		return Optional.ofNullable(CATEGORIES.get(kind));
	}

	private static Map<String, Category> categories() {
		Map<String, Category> map = new HashMap<>();
		for (String kind : Set.of(WELCOME, PRO_APPROVED, PRO_GRANTED, PRO_REJECTED, PRO_REVOKED, PRO_EXPIRING,
				PRO_ORDER_REMINDER, PRO_ORDER_NUDGE, PRO_PAYMENT_CONFIRMED, REFERRAL_REWARDED, CONTRIBUTION_ACCEPTED,
				LEVEL_TEST_PRIZE, CONDUCT_WARNING, CONDUCT_REMINDER)) {
			map.put(kind, Category.ACCOUNT);
		}
		for (String kind : Set.of(STARTER_PLAN, REVIEW_REMINDER, WEEKLY_DIGEST, REENGAGE)) {
			map.put(kind, Category.STUDY);
		}
		for (String kind : Set.of(NEW_POST, OFFER, ANNOUNCEMENT, PRO_EXPIRY_OFFER)) {
			map.put(kind, Category.NEWS);
		}
		for (String kind : Set.of(PRO_REQUEST_ADMIN, PRO_PAYMENT_CLAIMED, BUG_REPORT_ADMIN)) {
			map.put(kind, Category.STAFF);
		}
		return Map.copyOf(map);
	}

}
