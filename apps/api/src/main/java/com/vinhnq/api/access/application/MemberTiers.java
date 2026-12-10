package com.vinhnq.api.access.application;

/**
 * Port implemented by the pro module: what a member pays for now. Keeps access free of a dependency on pro (pro
 * depends on access for the Max launch flag, so the other direction would be a cycle).
 */
public interface MemberTiers {

	Tier tierOf(long userId);

	enum Tier {

		FREE, PRO, MAX

	}

}
