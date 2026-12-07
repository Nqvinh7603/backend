package com.vinhnq.api.referral.domain;

import java.time.Instant;

/**
 * One referral as the admin review list shows it.
 * @param referrer who shared the link
 * @param friend the account created with it
 * @param friendVerified the friend's email is verified (Google sign-in or a verified password)
 * @param evidence what the friend studied in the activation window, counted from server-recorded events only
 * @param approvedByName who paid it by hand (name, else email), null when the job paid it or it is unpaid
 */
public record AdminReferral(long id, Party referrer, Party friend, ReferralStatus status, String reason,
		Instant createdAt, Instant verifiedAt, Instant rewardedAt, int referrerDays, int referredDays,
		Instant approvedAt, String approvedByName, boolean friendVerified, Learning evidence) {

	/** One side of a referral: the few user columns an admin list shows. */
	public record Party(long id, String email, String name, String avatarUrl, int rank) {
	}

	public AdminReferral withEvidence(Learning learning) {
		return new AdminReferral(id, referrer, friend, status, reason, createdAt, verifiedAt, rewardedAt, referrerDays,
				referredDays, approvedAt, approvedByName, friendVerified, learning);
	}

}
