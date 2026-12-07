package com.vinhnq.api.referral.domain;

import java.util.Locale;

/**
 * Status filter of the admin review list. {@link #REVIEW} ("needs a look") = every BLOCKED referral plus PENDING ones
 * older than {@link #STALE_PENDING_DAYS} days.
 */
public enum ReferralFilter {

	REVIEW, ALL, PENDING, REWARDED, BLOCKED, EXPIRED;

	public static final int STALE_PENDING_DAYS = 3;

	/** Null or blank = {@link #REVIEW}; anything unknown is null (invalid input for the caller). */
	public static ReferralFilter parse(String value) {
		if (value == null || value.isBlank()) {
			return REVIEW;
		}
		try {
			return valueOf(value.strip().toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException ex) {
			return null;
		}
	}

}
