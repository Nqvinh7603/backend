package com.vinhnq.api.referral.domain;

import java.util.Locale;

/**
 * Reward rules. Both sides get {@link #REWARD_DAYS} of Pro when the referred account is verified; the referrer earns at
 * most {@link #MONTH_DAY_CAP} days and {@link #MONTH_REWARD_CAP} rewards per calendar month (Asia/Ho_Chi_Minh). The
 * last reward before the day cap is cut to what is left (e.g. 2 days); after a cap the friend still gets their days.
 */
public final class ReferralRules {

	public static final int REWARD_DAYS = 7;

	public static final int MONTH_DAY_CAP = 30;

	public static final int MONTH_REWARD_CAP = 10;

	private ReferralRules() {
	}

	/** Days the referrer gets for one more reward, given what they already earned this month. */
	public static int referrerDays(long rewardsThisMonth, long daysThisMonth) {
		if (rewardsThisMonth >= MONTH_REWARD_CAP) {
			return 0;
		}
		return (int) Math.max(0, Math.min(REWARD_DAYS, MONTH_DAY_CAP - daysThisMonth));
	}

	/**
	 * Same mailbox: case, {@code +tags}, and for Gmail the dots and googlemail.com do not make a different person.
	 */
	public static boolean sameMailbox(String a, String b) {
		return a != null && b != null && mailbox(a).equals(mailbox(b));
	}

	static String mailbox(String email) {
		String value = email.strip().toLowerCase(Locale.ROOT);
		int at = value.lastIndexOf('@');
		if (at < 0) {
			return value;
		}
		String local = value.substring(0, at);
		String domain = value.substring(at + 1);
		int plus = local.indexOf('+');
		if (plus >= 0) {
			local = local.substring(0, plus);
		}
		if (domain.equals("gmail.com") || domain.equals("googlemail.com")) {
			local = local.replace(".", "");
			domain = "gmail.com";
		}
		return local + "@" + domain;
	}

}
