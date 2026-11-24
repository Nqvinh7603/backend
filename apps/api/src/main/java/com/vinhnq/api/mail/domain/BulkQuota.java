package com.vinhnq.api.mail.domain;

/** Bulk mails sent in the last 24 hours against the daily cap. */
public record BulkQuota(long sentLast24h, int dailyCap) {

	public long remaining() {
		return Math.max(0, dailyCap - sentLast24h);
	}

}
