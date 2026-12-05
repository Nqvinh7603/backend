package com.vinhnq.api.pro.domain;

/** Where a Pro entitlement came from: an admin, an invite, a confirmed payment, or a member referral. */
public enum EntitlementSource {

	MANUAL, INVITE, PAYMENT, REFERRAL

}
