package com.vinhnq.api.auth.domain;

import com.vinhnq.api.user.domain.GoogleProfile;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Bootstrap owners from OWNER_EMAILS (case-insensitive); only a verified Google email counts. */
public final class OwnerEmails {

	private final Set<String> emails;

	public OwnerEmails(List<String> emails) {
		this.emails = emails.stream()
			.map(e -> e.strip().toLowerCase(Locale.ROOT))
			.filter(e -> !e.isEmpty())
			.collect(Collectors.toUnmodifiableSet());
	}

	public boolean isOwner(GoogleProfile profile) {
		return emails.stream().anyMatch(profile::hasVerifiedEmail);
	}

}
