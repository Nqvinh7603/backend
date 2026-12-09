package com.vinhnq.api.shared.security;

/** OAuth2 endpoints live under /api/auth so the Next.js /api/* proxy covers the whole flow. */
public final class AuthPaths {

	public static final String LOGIN = "/api/auth/login";

	public static final String LOGOUT = "/api/auth/logout";

	/** 200 with the tier when the SESSION cookie belongs to an active user, 401 otherwise; the web proxy gates pages on it. */
	public static final String SESSION = "/api/auth/session";

	public static final String REGISTER = "/api/auth/register";

	public static final String VERIFY = "/api/auth/verify";

	public static final String VERIFY_RESEND = "/api/auth/verify/resend";

	public static final String PASSWORD_FORGOT = "/api/auth/password/forgot";

	public static final String PASSWORD_RESET = "/api/auth/password/reset";

	/** Public Turnstile config of the password forms (site key or null). */
	public static final String TURNSTILE = "/api/auth/turnstile";

	/** Public: which sign-in providers are configured ({@code {"google":true,"github":bool}}). */
	public static final String PROVIDERS = "/api/auth/providers";

	public static final String AUTHORIZATION_BASE = "/api/auth/oauth2/authorization";

	public static final String CALLBACK_BASE = "/api/auth/oauth2/code";

	private AuthPaths() {
	}

}
