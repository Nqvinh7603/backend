package com.vinhnq.api.pro.domain;

/** Where a Pro entitlement came from: an admin, an invite, a confirmed payment, a member referral, an accepted contribution, or a gift code. */
public enum EntitlementSource {

	MANUAL, INVITE, PAYMENT, REFERRAL, CONTRIBUTION,
	/** A Pro gift code (/me/pro), unlocked after the member learned enough. */
	GIFT

}
