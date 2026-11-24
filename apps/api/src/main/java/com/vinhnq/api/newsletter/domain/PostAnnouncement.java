package com.vinhnq.api.newsletter.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * What the admin wants to announce. The web app owns the posts, so it sends the metadata; only site-relative paths
 * are accepted and the server prefixes its own base URL, so a campaign can never link off-site.
 *
 * @param coverPath site-relative PNG/JPEG cover, or null
 * @param coverDarkPath its dark variant, or null
 * @param copies by locale ({@code vi} required, {@code en} optional); subscribers get their language, else vi
 */
public record PostAnnouncement(String slug, String coverPath, String coverDarkPath, Map<String, PostCopy> copies) {

	private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,199}");

	private static final Pattern PATH = Pattern.compile("/[A-Za-z0-9._~/-]{0,500}");

	public PostAnnouncement {
		if (slug == null || !SLUG.matcher(slug).matches()) {
			throw new InvalidInputException("slug must be lower-case letters, digits and dashes");
		}
		checkImage("coverPath", coverPath);
		checkImage("coverDarkPath", coverDarkPath);
		copies = copies == null ? Map.of() : Map.copyOf(copies);
		if (!copies.containsKey("vi")) {
			throw new InvalidInputException("copies.vi is required");
		}
		for (Map.Entry<String, PostCopy> e : copies.entrySet()) {
			if (!e.getKey().equals("vi") && !e.getKey().equals("en")) {
				throw new InvalidInputException("copies only take vi and en");
			}
			PostCopy copy = e.getValue();
			if (copy == null || copy.title() == null || copy.title().isBlank() || copy.title().length() > 240) {
				throw new InvalidInputException("copies." + e.getKey() + ".title is required (at most 240 chars)");
			}
			if (copy.description() != null && copy.description().length() > 1000) {
				throw new InvalidInputException("copies." + e.getKey() + ".description is at most 1000 chars");
			}
			if (!isSitePath(copy.path())) {
				throw new InvalidInputException("copies." + e.getKey() + ".path must be a site-relative path");
			}
		}
	}

	/** The copy for a subscriber's locale, falling back to Vietnamese. */
	public PostCopy copyFor(String locale) {
		return copies.getOrDefault(locale, copies.get("vi"));
	}

	private static void checkImage(String field, String path) {
		if (path != null && !isSitePath(path)) {
			throw new InvalidInputException(field + " must be a site-relative path");
		}
		if (path != null && !path.matches(".*\\.(png|jpe?g|gif)")) {
			throw new InvalidInputException(field + " must be a PNG, JPEG or GIF (WebP does not show in Outlook)");
		}
	}

	private static boolean isSitePath(String path) {
		return path != null && PATH.matcher(path).matches() && !path.contains("//") && !path.contains("..");
	}

}
