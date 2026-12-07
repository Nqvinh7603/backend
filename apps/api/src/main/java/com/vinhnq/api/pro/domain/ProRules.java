package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.net.URI;
import java.util.Locale;
import java.util.Set;

/** Validation of the "request Pro" form. */
public final class ProRules {

	public static final int MAX_GOAL = 500;

	public static final int MAX_URL = 300;

	public static final int MAX_NOTE = 500;

	public static final int MAX_GRANT_MESSAGE = 300;

	private static final Set<String> PROFILE_HOSTS = Set.of("linkedin.com", "www.linkedin.com", "github.com",
			"www.github.com");

	private ProRules() {
	}

	public static String goal(String goal) {
		String g = blankToNull(goal);
		if (g != null && g.length() > MAX_GOAL) {
			throw new InvalidInputException("goal must be at most " + MAX_GOAL + " characters");
		}
		return g;
	}

	/** Optional LinkedIn or GitHub profile URL (http or https). */
	public static String profileUrl(String url) {
		String u = blankToNull(url);
		if (u == null) {
			return null;
		}
		if (u.length() > MAX_URL) {
			throw new InvalidInputException("profileUrl must be at most " + MAX_URL + " characters");
		}
		try {
			URI uri = URI.create(u);
			String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
			String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
			if ((scheme.equals("https") || scheme.equals("http")) && PROFILE_HOSTS.contains(host)
					&& uri.getUserInfo() == null) {
				return u;
			}
		}
		catch (IllegalArgumentException ex) {
			// fall through
		}
		throw new InvalidInputException("profileUrl must be a LinkedIn or GitHub URL");
	}

	/** The admin's optional message to the user on a direct grant (plain text, shown in the mail). */
	public static String grantMessage(String message) {
		String m = blankToNull(message);
		if (m != null && m.length() > MAX_GRANT_MESSAGE) {
			throw new InvalidInputException("message must be at most " + MAX_GRANT_MESSAGE + " characters");
		}
		return m;
	}

	public static String note(String note) {
		String n = blankToNull(note);
		if (n != null && n.length() > MAX_NOTE) {
			throw new InvalidInputException("note must be at most " + MAX_NOTE + " characters");
		}
		return n;
	}

	public static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

}
