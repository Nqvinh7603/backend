package com.vinhnq.api.shared.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.Serial;
import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizationRequestRepository;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;

/**
 * "Connect GitHub" from account settings: an OAuth2 login that links the provider account to the member who is
 * already signed in, instead of signing someone in.
 * <ol>
 * <li>{@link #start} (called from a CSRF-protected POST by the signed-in member) keeps a one-time nonce bound to that
 * member's id in the session (10 minutes) and returns the authorization URL carrying it ({@code ?link=nonce}).</li>
 * <li>The authorization request resolver accepts {@code ?link} only if the nonce matches, has not expired, names the same
 * provider and the session still belongs to the same member; it then stores the member's id <em>inside</em> the
 * OAuth2 authorization request, which Spring keys by the random {@code state} it checks on the callback. A forged or
 * replayed {@code link} gets no authorization redirect at all.</li>
 * <li>On the callback, {@link #requests()} hands that id to the success handler as a request attribute
 * ({@link #linkUserId}), so a link always lands on the member who started it.</li>
 * </ol>
 */
public final class OAuth2Linking {

	/** Session attribute holding the pending {@link Intent}. */
	static final String INTENT_ATTRIBUTE = "sr.oauthLink";

	/** Authorization-request attribute (stored with the state) and, on the callback, request attribute. */
	static final String LINK_USER_ATTRIBUTE = "sr.linkUserId";

	static final String LINK_PARAM = "link";

	public static final Duration TTL = Duration.ofMinutes(10);

	/** Authorization-request attribute and, on the callback, request attribute: the link started from /en. */
	static final String LINK_EN_ATTRIBUTE = "sr.linkEn";

	private static final SecureRandom RANDOM = new SecureRandom();

	private OAuth2Linking() {
	}

	/**
	 * Starts linking {@code registrationId} to {@code userId} (the signed-in member).
	 * @return the same-origin path the browser opens to go to the provider
	 */
	public static String start(HttpServletRequest request, long userId, String registrationId, boolean english) {
		byte[] bytes = new byte[24];
		RANDOM.nextBytes(bytes);
		String nonce = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		request.getSession()
			.setAttribute(INTENT_ATTRIBUTE, new Intent(nonce, userId, registrationId, english, Instant.now().plus(TTL)));
		return AuthPaths.AUTHORIZATION_BASE + "/" + registrationId + "?" + LINK_PARAM + "=" + nonce;
	}

	/** The member a just-completed provider login must be linked to, or null for an ordinary sign-in. */
	public static Long linkUserId(HttpServletRequest request) {
		return request.getAttribute(LINK_USER_ATTRIBUTE) instanceof Long id ? id : null;
	}

	/**
	 * Where a link ends: the account settings ({@code /me/}, or {@code /en/me/}) with {@code ?connect=outcome}, anchored
	 * at the connections box.
	 */
	public static String settingsPath(HttpServletRequest request, String outcome) {
		return (Boolean.TRUE.equals(request.getAttribute(LINK_EN_ATTRIBUTE)) ? "/en" : "") + "/me/?connect=" + outcome
				+ "#connections";
	}

	/** Resolver for {@code /api/auth/oauth2/authorization/{id}}: the default one plus the {@code ?link} check. */
	static OAuth2AuthorizationRequestResolver resolver(ClientRegistrationRepository registrations) {
		var defaults = new DefaultOAuth2AuthorizationRequestResolver(registrations, AuthPaths.AUTHORIZATION_BASE);
		return new OAuth2AuthorizationRequestResolver() {

			@Override
			public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
				return withLink(request, defaults.resolve(request));
			}

			@Override
			public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String registrationId) {
				return withLink(request, defaults.resolve(request, registrationId));
			}

		};
	}

	static OAuth2AuthorizationRequest withLink(HttpServletRequest request, OAuth2AuthorizationRequest resolved) {
		String nonce = request.getParameter(LINK_PARAM);
		if (resolved == null || nonce == null) {
			return resolved;
		}
		Intent intent = consumeIntent(request, nonce, resolved.getAttribute(OAuth2ParameterNames.REGISTRATION_ID));
		if (intent == null) {
			return null; // no redirect: the request falls through to the 401/404 of the filter chain
		}
		return OAuth2AuthorizationRequest.from(resolved).attributes(a -> {
			a.put(LINK_USER_ATTRIBUTE, intent.userId());
			a.put(LINK_EN_ATTRIBUTE, intent.english());
		}).build();
	}

	/** The intent if {@code nonce} is the live intent for this provider and session user; always single use. */
	private static Intent consumeIntent(HttpServletRequest request, String nonce, String registrationId) {
		HttpSession session = request.getSession(false);
		if (session == null || !(session.getAttribute(INTENT_ATTRIBUTE) instanceof Intent intent)) {
			return null;
		}
		session.removeAttribute(INTENT_ATTRIBUTE);
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		boolean sameUser = auth != null && auth.getPrincipal() instanceof SessionUser user && user.id() == intent.userId();
		boolean valid = MessageDigest.isEqual(nonce.getBytes(StandardCharsets.UTF_8),
				intent.nonce().getBytes(StandardCharsets.UTF_8)) && intent.registrationId().equals(registrationId)
				&& Instant.now().isBefore(intent.expiresAt()) && sameUser;
		return valid ? intent : null;
	}

	/** Session-backed repository that hands the link target of the removed request to the callback's handlers. */
	static AuthorizationRequestRepository<OAuth2AuthorizationRequest> requests() {
		var session = new HttpSessionOAuth2AuthorizationRequestRepository();
		return new AuthorizationRequestRepository<>() {

			@Override
			public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
				return session.loadAuthorizationRequest(request);
			}

			@Override
			public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorizationRequest,
					HttpServletRequest request, HttpServletResponse response) {
				session.saveAuthorizationRequest(authorizationRequest, request, response);
			}

			@Override
			public OAuth2AuthorizationRequest removeAuthorizationRequest(HttpServletRequest request,
					HttpServletResponse response) {
				OAuth2AuthorizationRequest removed = session.removeAuthorizationRequest(request, response);
				if (removed != null && removed.getAttribute(LINK_USER_ATTRIBUTE) instanceof Long userId) {
					request.setAttribute(LINK_USER_ATTRIBUTE, userId);
					request.setAttribute(LINK_EN_ATTRIBUTE, Boolean.TRUE.equals(removed.getAttribute(LINK_EN_ATTRIBUTE)));
				}
				return removed;
			}

		};
	}

	record Intent(String nonce, long userId, String registrationId, boolean english, Instant expiresAt)
			implements Serializable {

		@Serial
		private static final long serialVersionUID = 1L;

	}

}
