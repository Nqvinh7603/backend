package com.vinhnq.api.pro.domain;

/** Signals of copying or account sharing. */
public enum AlertKind {

	/** Reached the daily limit of distinct full answers. */
	LIMIT_HIT,
	/** More distinct countries in one day than allowed. */
	MULTI_COUNTRY,
	/** More distinct sessions in one day than allowed. */
	MULTI_SESSION,
	/** Many distinct questions within a few minutes. */
	BURST

}
