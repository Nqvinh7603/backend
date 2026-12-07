package com.vinhnq.api.pro.domain;

/** Where a Pro entitlement came from: an admin, an invite, a confirmed payment, a member referral, or an accepted contribution. */
public enum EntitlementSource {

	MANUAL, INVITE, PAYMENT, REFERRAL, CONTRIBUTION

}
