package com.vinhnq.api.referral.domain;

/** PENDING until the referred account is verified, then REWARDED; BLOCKED never pays (reason says why). */
public enum ReferralStatus {

	PENDING, REWARDED, BLOCKED

}
