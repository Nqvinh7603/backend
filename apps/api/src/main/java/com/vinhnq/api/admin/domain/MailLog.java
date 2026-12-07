package com.vinhnq.api.admin.domain;

import java.time.Instant;
import java.util.List;

/** The send log of the admin Email screen: outbox rows, recipient masked, never the body. */
public final class MailLog {

	public static final int ERROR_PREVIEW = 140;

	private MailLog() {
	}

	/** @param error the last error, cut to {@link #ERROR_PREVIEW} characters in the list and in full in the detail */
	public record Entry(long id, String kind, String recipient, String subject, String status, int attempts,
			Instant createdAt, Instant sentAt, Instant nextAttemptAt, String error, Long campaignId) {
	}

	public record Page(List<Entry> items, long total) {
	}

	/**
	 * {@code d***@gmail.com}: the first character of the local part, then three stars; the domain stays (it tells
	 * Gmail from Outlook problems). Something that is not an address becomes {@code ***}.
	 */
	public static String mask(String email) {
		if (email == null) {
			return "***";
		}
		int at = email.lastIndexOf('@');
		if (at <= 0 || at == email.length() - 1) {
			return "***";
		}
		return email.charAt(0) + "***" + email.substring(at);
	}

}
