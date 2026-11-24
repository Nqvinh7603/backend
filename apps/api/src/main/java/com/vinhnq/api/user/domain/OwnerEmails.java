package com.vinhnq.api.user.domain;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Bootstrap owners from OWNER_EMAILS (case-insensitive); only a verified email counts. */
public final class OwnerEmails {

	private final Set<String> emails;

	public OwnerEmails(List<String> emails) {
		this.emails = emails.stream()
			.map(e -> e.strip().toLowerCase(Locale.ROOT))
			.filter(e -> !e.isEmpty())
			.collect(Collectors.toUnmodifiableSet());
	}

	/** @param verifiedEmail an email whose ownership was proven (Google verified it, or our link was clicked) */
	public boolean isOwner(String verifiedEmail) {
		return verifiedEmail != null && emails.contains(verifiedEmail.strip().toLowerCase(Locale.ROOT));
	}

}
