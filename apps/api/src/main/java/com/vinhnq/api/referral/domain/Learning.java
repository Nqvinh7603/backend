package com.vinhnq.api.referral.domain;

/**
 * What a member learned in a time window, read from their synced progress: interview questions (kb-* cards) answered
 * and different Vietnam days with any study.
 */
public record Learning(int questions, int activeDays) {

	public static final Learning NONE = new Learning(0, 0);

}
