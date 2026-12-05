package com.vinhnq.api.shared.security;

import java.io.Serial;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * Authentication kept in the (JDBC) session after Google or password login. Its name is the user id, which is what
 * Spring Session indexes as principal name. Authorities are refreshed from the database on every request.
 */
public final class SessionAuthentication extends AbstractAuthenticationToken {

	@Serial
	private static final long serialVersionUID = 1L;

	private final SessionUser user;

	/** Set only on the per-request authentication of an impersonated session; never stored in the session. */
	private final Impersonation impersonation;

	private SessionAuthentication(SessionUser user, List<GrantedAuthority> authorities, Impersonation impersonation) {
		super(authorities);
		this.user = user;
		this.impersonation = impersonation;
		setAuthenticated(true);
	}

	/** @param role role key without the {@code ROLE_} prefix */
	public static SessionAuthentication of(long userId, String role) {
		return of(userId, role, Set.of());
	}

	/**
	 * Authorities are {@code ROLE_<role>} plus {@code PERM_<permission>} for each permission of the role.
	 * @param permissions permission keys without the {@code PERM_} prefix
	 */
	public static SessionAuthentication of(long userId, String role, Set<String> permissions) {
		return new SessionAuthentication(new SessionUser(userId), authorities(role, permissions), null);
	}

	/** The member as principal, with the owner's impersonation attached (per request only). */
	static SessionAuthentication impersonating(Impersonation impersonation, String role, Set<String> permissions) {
		return new SessionAuthentication(new SessionUser(impersonation.targetId()), authorities(role, permissions),
				impersonation);
	}

	private static List<GrantedAuthority> authorities(String role, Set<String> permissions) {
		List<GrantedAuthority> authorities = new ArrayList<>();
		authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
		permissions.stream().sorted().forEach(p -> authorities.add(new SimpleGrantedAuthority("PERM_" + p)));
		return authorities;
	}

	/** Null unless the owner is acting as this principal. */
	public Impersonation impersonation() {
		return impersonation;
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
