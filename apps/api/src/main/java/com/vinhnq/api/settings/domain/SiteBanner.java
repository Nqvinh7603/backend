package com.vinhnq.api.settings.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.regex.Pattern;

/**
 * The site-wide top banner. {@code link} is a site-relative path ({@code /me/pro/?voucher=TET20}) or null; at most
 * one banner is active, and it shows between {@code startsAt} and {@code endsAt} (either may be open).
 */
public record SiteBanner(long id, String textVi, String textEn, String link, Instant startsAt, Instant endsAt,
		boolean active, Instant updatedAt) {

	public static final int MAX_TEXT = 300;

	/** A path on this site: one leading slash, then no slash or backslash first, no whitespace or backslash. */
	private static final Pattern RELATIVE = Pattern.compile("/([^/\\\\\\s][^\\s\\\\]*)?");

	public boolean showsAt(Instant now) {
		return active && (startsAt == null || !now.isBefore(startsAt)) && (endsAt == null || now.isBefore(endsAt));
	}

	public static boolean isRelativeLink(String link) {
		return link != null && link.length() <= MAX_TEXT && RELATIVE.matcher(link).matches();
	}

	public static void validate(String textVi, String textEn, String link, Instant startsAt, Instant endsAt) {
		if (textVi == null || textVi.isBlank() || textVi.length() > MAX_TEXT || textEn == null || textEn.isBlank()
				|| textEn.length() > MAX_TEXT) {
			throw new InvalidInputException("textVi and textEn are required (at most " + MAX_TEXT + " characters)");
		}
		if (link != null && !isRelativeLink(link)) {
			throw new InvalidInputException("link must be a path on this site, e.g. /me/pro/?voucher=TET20");
		}
		if (startsAt != null && endsAt != null && !endsAt.isAfter(startsAt)) {
			throw new InvalidInputException("endsAt must be after startsAt");
		}
	}

}
