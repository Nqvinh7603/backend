package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** One Max period a member paid for: the plan it was bought as ({@code MAX_3M}…) and when it runs. */
public record PaidMax(String planCode, Instant startsAt, Instant expiresAt) {

	public boolean runsAt(Instant at) {
		return !at.isBefore(startsAt) && at.isBefore(expiresAt);
	}

}
