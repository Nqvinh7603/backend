package com.vinhnq.api.referral.domain;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;

/**
 * Reward rules. A referral pays once the referred member is verified and the API itself recorded
 * {@link #MIN_QUESTIONS} distinct study items (Pro answers opened, exercises run, Pro posts read, daily challenges) on
 * {@link #MIN_ACTIVE_DAYS} different Vietnam days, all within {@link #WINDOW_DAYS} days of signing up; otherwise it
 * expires. The synced progress document never activates a referral: the client writes it, timestamps included. The friend then always gets {@link #REWARD_DAYS}. The referrer gets them too when their account
 * is {@link #REFERRER_MIN_AGE_DAYS} days old and has learned {@link #MIN_QUESTIONS} questions, at most
 * {@link #MONTH_REWARD_CAP} rewards per calendar month (Asia/Ho_Chi_Minh) and {@link #LIFETIME_DAY_CAP} days in total;
 * the last reward before that total is cut to what is left (e.g. 4 days).
 */
public final class ReferralRules {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	public static final int REWARD_DAYS = 7;

	public static final int LIFETIME_DAY_CAP = 60;

	public static final int MONTH_REWARD_CAP = 10;

	/**
	 * Distinct server-recorded study items the friend needs, and interview questions (kb-* cards of the synced
	 * progress) the referrer must have learned.
	 */
	public static final int MIN_QUESTIONS = 5;

	/** Different Vietnam days the friend must study on. */
	public static final int MIN_ACTIVE_DAYS = 2;

	/** Days after the sign-up the friend has to be verified and study; then the referral expires. */
	public static final int WINDOW_DAYS = 14;

	public static final int REFERRER_MIN_AGE_DAYS = 3;

	private ReferralRules() {
	}

	/** Days the referrer gets for one more reward, given their rewards this month and days earned in total. */
	public static int referrerDays(long rewardsThisMonth, long daysEarned) {
		if (rewardsThisMonth >= MONTH_REWARD_CAP) {
			return 0;
		}
		return (int) Math.max(0, Math.min(REWARD_DAYS, LIFETIME_DAY_CAP - daysEarned));
	}

	/** When a referral captured at {@code capturedAt} stops waiting. */
	public static Instant deadline(Instant capturedAt) {
		return capturedAt.plus(Duration.ofDays(WINDOW_DAYS));
	}

	/** Whether the friend studied enough to pay the referral. */
	public static boolean activated(Learning learning) {
		return learning.questions() >= MIN_QUESTIONS && learning.activeDays() >= MIN_ACTIVE_DAYS;
	}

	/** Whether the referrer can earn days now: account old enough and some real learning of their own. */
	public static boolean referrerEligible(Instant referrerCreatedAt, int referrerQuestions, Instant now) {
		return referrerCreatedAt != null
				&& !referrerCreatedAt.plus(Duration.ofDays(REFERRER_MIN_AGE_DAYS)).isAfter(now)
				&& referrerQuestions >= MIN_QUESTIONS;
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
