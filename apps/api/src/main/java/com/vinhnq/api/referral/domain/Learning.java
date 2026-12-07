package com.vinhnq.api.referral.domain;

/**
 * What a member studied in a time window, counted from events the API recorded itself (see
 * {@code ReferralRepository#serverLearning}): distinct study items (Pro answers, exercises run, Pro posts, daily
 * challenges) and different Vietnam days with any of them.
 */
public record Learning(int questions, int activeDays) {

	public static final Learning NONE = new Learning(0, 0);

}
