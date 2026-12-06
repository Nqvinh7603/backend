package com.vinhnq.api.referral.domain;

/**
 * PENDING until the referred member is verified and studied enough, then REWARDED; EXPIRED when that did not happen in
 * time; BLOCKED never pays (reason says why).
 */
public enum ReferralStatus {

	PENDING, REWARDED, BLOCKED, EXPIRED

}
