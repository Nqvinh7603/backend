package com.vinhnq.api.pro.domain;

/** Access tiers: GUEST (no session) is never stored, so only the signed-in tiers exist here. */
public enum Tier {

	MEMBER, PRO

}
