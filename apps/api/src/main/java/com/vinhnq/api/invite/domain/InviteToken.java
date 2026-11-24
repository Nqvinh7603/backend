package com.vinhnq.api.invite.domain;

import com.vinhnq.api.shared.domain.SecretToken;

/** An invite link token; see {@link SecretToken}. Only {@link #hash()} is ever stored. */
public record InviteToken(String value) {

	public InviteToken {
		if (!isWellFormed(value)) {
			throw new IllegalArgumentException("Malformed invite token");
		}
	}

	public static InviteToken generate() {
		return new InviteToken(SecretToken.generate().value());
	}

	public static boolean isWellFormed(String value) {
		return SecretToken.isWellFormed(value);
	}

	public String hash() {
		return new SecretToken(value).hash();
	}

}
