package com.vinhnq.api.account.domain;

import java.text.Normalizer;
import java.time.Duration;
import java.util.Locale;
import java.util.Set;

/**
 * Self-service account deletion rules: the member types XOA (vi, "XÓA" accepted) or DELETE (en); a password account
 * confirms its password, a Google-only account must have signed in within {@link #REAUTH_MAX_AGE}; owner and admin
 * accounts are refused until demoted (the site must always keep an owner).
 */
public final class DeletionRules {

	public static final Duration REAUTH_MAX_AGE = Duration.ofMinutes(10);

	static final Set<String> STAFF_ROLES = Set.of("OWNER", "ADMIN");

	private static final Set<String> CONFIRMATIONS = Set.of("XOA", "DELETE");

	private DeletionRules() {
	}

	/** Case and Vietnamese accents do not matter ("xóa", "Xoá" and "XOA" are the same word). */
	public static boolean confirmed(String typed) {
		if (typed == null) {
			return false;
		}
		String plain = Normalizer.normalize(typed.strip(), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
		return CONFIRMATIONS.contains(plain.toUpperCase(Locale.ROOT));
	}

	public static boolean isStaff(String roleKey) {
		return roleKey != null && STAFF_ROLES.contains(roleKey);
	}

}
