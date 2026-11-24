package com.vinhnq.api.invite.domain;

import java.util.Locale;

public enum InviteStatus {

	PENDING, ACCEPTED, REVOKED, EXPIRED;

	/** Parses the lowercase query value ({@code pending}, ...). */
	public static InviteStatus parse(String value) {
		return valueOf(value.strip().toUpperCase(Locale.ROOT));
	}

}
