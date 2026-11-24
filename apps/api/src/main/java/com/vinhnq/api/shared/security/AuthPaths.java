package com.vinhnq.api.shared.security;

/** OAuth2 endpoints live under /api/auth so the Next.js /api/* proxy covers the whole flow. */
public final class AuthPaths {

	public static final String LOGIN = "/api/auth/login";

	public static final String LOGOUT = "/api/auth/logout";

	public static final String AUTHORIZATION_BASE = "/api/auth/oauth2/authorization";

	public static final String CALLBACK_BASE = "/api/auth/oauth2/code";

	private AuthPaths() {
	}

}
