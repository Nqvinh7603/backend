package com.vinhnq.api.profile.domain;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The handle in {@code /u/<username>}: 3-30 characters, lowercase letters, digits, {@code _} and {@code -}, starting
 * and ending with a letter or digit, never one of the reserved words (routes, roles, the site's own names).
 */
public final class Username {

	private static final Pattern FORMAT = Pattern.compile("^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$");

	static final Set<String> RESERVED = Set.of("admin", "administrator", "root", "system", "owner", "moderator", "mod",
			"editor", "member", "staff", "support", "help", "api", "app", "www", "mail", "email", "u", "user", "users",
			"me", "my", "profile", "profiles", "settings", "account", "login", "logout", "signin", "signup", "register",
			"auth", "oauth", "invite", "admin-console", "leaderboard", "ranking", "posts", "post", "book", "roadmap",
			"interview", "review", "architecture", "project", "vocab", "privacy", "terms", "about", "search", "tags",
			"en", "vi", "null", "undefined", "anonymous", "guest", "everyone", "official", "security", "abuse",
			"steelreed", "steel-reed", "vinhnq", "backend", "so-on-backend", "sob");

	private Username() {
	}

	/** @return the normalised (lowercase, trimmed) username */
	public static String validate(String raw) {
		String name = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
		if (!FORMAT.matcher(name).matches() || name.contains("--") || name.contains("__")) {
			throw new ProfileException("username_invalid",
					"Use 3-30 lowercase letters, digits, - or _, starting and ending with a letter or digit");
		}
		if (RESERVED.contains(name) || name.startsWith("admin") || name.startsWith("steelreed")) {
			throw new ProfileException("username_reserved", "This username is reserved");
		}
		return name;
	}

}
