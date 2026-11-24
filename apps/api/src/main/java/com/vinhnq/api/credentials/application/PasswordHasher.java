package com.vinhnq.api.credentials.application;

import java.util.Map;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * bcrypt, cost 12, behind a {@link DelegatingPasswordEncoder} ({@code {bcrypt}...} prefix) so the algorithm can be
 * changed later and old hashes upgraded on login. (Spring's Argon2 encoder needs BouncyCastle; bcrypt does not.)
 */
@Component
class PasswordHasher {

	private static final int BCRYPT_COST = 12;

	private final PasswordEncoder encoder = new DelegatingPasswordEncoder("bcrypt",
			Map.of("bcrypt", new BCryptPasswordEncoder(BCRYPT_COST)));

	/** Compared against when the email has no password, so both paths cost one bcrypt check. */
	private final String dummyHash = encoder.encode("timing-equaliser-not-a-real-password");

	String hash(String password) {
		return encoder.encode(password);
	}

	/** @param hash the stored hash, or null when the account has no password */
	boolean matches(String password, String hash) {
		boolean matched = encoder.matches(password, hash == null ? dummyHash : hash);
		return matched && hash != null;
	}

	boolean needsRehash(String hash) {
		return encoder.upgradeEncoding(hash);
	}

}
