package com.vinhnq.api.shared.security;

import java.io.Serial;
import java.io.Serializable;

/** The principal stored in the session for every login method: just our user id. */
public record SessionUser(long id) implements Serializable {

	@Serial
	private static final long serialVersionUID = 1L;

}
