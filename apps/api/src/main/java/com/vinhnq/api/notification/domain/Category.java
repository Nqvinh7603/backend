package com.vinhnq.api.notification.domain;

import java.util.Locale;

/** What a member can switch off as a group. */
public enum Category {

	/** Plans, orders, account: always on. */
	ACCOUNT,
	/** Starter questions, reviews due, weekly summary. */
	STUDY,
	/** New posts, features, offers. */
	NEWS,
	/** Replies to the member's comments. */
	COMMUNITY,
	/** The site owner only: new comments, requests, reports. */
	STAFF;

	public boolean canMute() {
		return this != ACCOUNT;
	}

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

}
