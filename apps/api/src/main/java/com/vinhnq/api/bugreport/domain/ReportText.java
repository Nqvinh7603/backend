package com.vinhnq.api.bugreport.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Cleans what the browser attaches before it is stored, so a report never carries a secret or more personal data than
 * the sender typed: the page is a path plus harmless query parameters (tokens, codes, emails dropped), console errors
 * lose email addresses and long token-like strings. The web dialog does the same first; this is the server's copy.
 */
public final class ReportText {

	/** Query parameters dropped from the page URL (lower case; also any name containing "token" or "secret"). */
	static final Set<String> SECRET_PARAMS = Set.of("token", "code", "state", "session", "key", "password", "email",
			"sig", "signature", "auth", "otp", "ticket");

	private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");

	/** JWTs, hex / base64 runs of 24+ characters: session ids, API keys, signed links. */
	private static final Pattern TOKEN = Pattern.compile("\\b(eyJ[\\w-]+\\.[\\w-]+\\.[\\w-]*|[A-Za-z0-9_\\-+=]{24,})");

	private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}&&[^\\n\\t]]");

	private static final Pattern VALID_EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$");

	private static final Pattern LOCALE = Pattern.compile("^[a-z]{2}(-[A-Za-z]{2})?$");

	private static final Pattern VIEWPORT = Pattern.compile("^\\d{2,5}x\\d{2,5}$");

	private ReportText() {
	}

	/** Trimmed text without control characters (new lines and tabs kept); blank → null; longer than max → cut. */
	public static String optional(String value, int max) {
		if (value == null) {
			return null;
		}
		String cleaned = CONTROL.matcher(value).replaceAll("").strip();
		if (cleaned.isEmpty()) {
			return null;
		}
		return cleaned.length() > max ? cleaned.substring(0, max) : cleaned;
	}

	/** A plausible reply address, lower-cased; blank → null; anything else is a 400. */
	public static String email(String value) {
		String email = optional(value, BugReportLimits.EMAIL_MAX + 1);
		if (email == null) {
			return null;
		}
		if (email.length() > BugReportLimits.EMAIL_MAX || !VALID_EMAIL.matcher(email).matches()) {
			throw new InvalidInputException("email is not a valid address");
		}
		return email.toLowerCase(Locale.ROOT);
	}

	/**
	 * The page the report was sent from, as a site path: an absolute URL loses its origin, a fragment is dropped, query
	 * parameters that look secret are removed. Anything that is not a path (javascript:, another scheme) → null.
	 */
	public static String pagePath(String value) {
		String raw = optional(value, BugReportLimits.URL_MAX * 2);
		if (raw == null) {
			return null;
		}
		String path = raw.replaceFirst("^https?://[^/?#]+", "");
		int hash = path.indexOf('#');
		if (hash >= 0) {
			path = path.substring(0, hash);
		}
		if (!path.startsWith("/") || path.startsWith("//")) {
			return null;
		}
		int question = path.indexOf('?');
		if (question >= 0) {
			String query = keepSafeParams(path.substring(question + 1));
			path = path.substring(0, question) + (query.isEmpty() ? "" : "?" + query);
		}
		return path.length() > BugReportLimits.URL_MAX ? path.substring(0, BugReportLimits.URL_MAX) : path;
	}

	private static String keepSafeParams(String query) {
		List<String> kept = new ArrayList<>();
		for (String pair : query.split("&")) {
			if (pair.isEmpty()) {
				continue;
			}
			String name = decode(pair.split("=", 2)[0]);
			String decoded = decode(pair);
			if (name == null || decoded == null) {
				continue;
			}
			name = name.toLowerCase(Locale.ROOT);
			boolean secret = SECRET_PARAMS.contains(name) || name.contains("token") || name.contains("secret");
			if (!secret && !EMAIL.matcher(decoded).find() && !TOKEN.matcher(decoded).find()) {
				kept.add(pair);
			}
		}
		return String.join("&", kept);
	}

	/** Malformed escapes (a stray %) → null, and the pair is dropped. */
	private static String decode(String value) {
		try {
			return URLDecoder.decode(value, StandardCharsets.UTF_8);
		}
		catch (IllegalArgumentException ex) {
			return null;
		}
	}

	/** At most {@link BugReportLimits#CONSOLE_ERRORS} one-line messages, each scrubbed and cut. */
	public static List<String> consoleErrors(List<String> values) {
		if (values == null) {
			return List.of();
		}
		List<String> cleaned = new ArrayList<>();
		for (String value : values) {
			String line = scrub(optional(value, BugReportLimits.CONSOLE_ERROR_MAX * 4));
			if (line != null) {
				line = line.replaceAll("\\s+", " ");
				cleaned.add(line.length() > BugReportLimits.CONSOLE_ERROR_MAX
						? line.substring(0, BugReportLimits.CONSOLE_ERROR_MAX) : line);
			}
			if (cleaned.size() == BugReportLimits.CONSOLE_ERRORS) {
				break;
			}
		}
		return cleaned;
	}

	/** Emails → [email], token-like runs → [token]. */
	public static String scrub(String value) {
		if (value == null) {
			return null;
		}
		return TOKEN.matcher(EMAIL.matcher(value).replaceAll("[email]")).replaceAll("[token]");
	}

	/** "vi", "en", "en-US"…; anything else → null. */
	public static String locale(String value) {
		String locale = optional(value, 8);
		return locale != null && LOCALE.matcher(locale).matches() ? locale : null;
	}

	/** "390x844"; anything else → null. */
	public static String viewport(String value) {
		String viewport = optional(value, 16);
		return viewport != null && VIEWPORT.matcher(viewport).matches() ? viewport : null;
	}

}
