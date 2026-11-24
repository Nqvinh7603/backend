package com.vinhnq.api.shared.security;

import java.io.Serial;
import java.util.List;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * Authentication kept in the (JDBC) session after Google or password login. Its name is the user id, which is what
 * Spring Session indexes as principal name. Authorities are refreshed from the database on every request.
 */
public final class SessionAuthentication extends AbstractAuthenticationToken {

	@Serial
	private static final long serialVersionUID = 1L;

	private final SessionUser user;

	private SessionAuthentication(SessionUser user, String role) {
		super(List.of(new SimpleGrantedAuthority("ROLE_" + role)));
		this.user = user;
		setAuthenticated(true);
	}

	/** @param role role name without the {@code ROLE_} prefix */
	public static SessionAuthentication of(long userId, String role) {
		return new SessionAuthentication(new SessionUser(userId), role);
	}

	public static String principalName(long userId) {
		return Long.toString(userId);
	}

	@Override
	public Object getCredentials() {
		return null;
	}

	@Override
	public SessionUser getPrincipal() {
		return user;
	}

	@Override
	public String getName() {
		return principalName(user.id());
	}

}
