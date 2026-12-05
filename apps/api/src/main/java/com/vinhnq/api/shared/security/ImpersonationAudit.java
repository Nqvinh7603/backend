package com.vinhnq.api.shared.security;

/** Port implemented by the admin feature: audit rows written by the security filter while impersonating. */
public interface ImpersonationAudit {

	/** Reasons an impersonation ends outside the stop endpoint. */
	String EXPIRED = "expired";

	String INVALID = "invalid";

	/** {@code impersonation.stop} (actor owner, target the member) with the reason (stop, expired, invalid). */
	void ended(Impersonation impersonation, String reason);

	/** {@code impersonation.write}: method and path only (never bodies or query strings), both ids. */
	void write(Impersonation impersonation, String method, String path, boolean blocked);

}
