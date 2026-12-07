package com.vinhnq.api.auth.web;

import com.vinhnq.api.auth.application.SignInService;
import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.auth.domain.SignInResult.Rejected;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.ConsentSource;
import com.vinhnq.api.user.domain.GoogleProfile;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

/**
 * After Google sign-in: apply our sign-in rules, replace the Google token in the session with our
 * {@code SessionAuthentication}, then send the browser back to the site.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class LoginSuccessHandler implements AuthenticationSuccessHandler {

	/** Marketing consent ticked on the sign-up page before going to Google. */
	static final String CONSENT_COOKIE = "sr_mc";

	/** Where a first Google sign-in (a new account) lands. */
	static final String WELCOME_PATH = "/?welcome=1";

	private final SignInService signIn;

	private final SessionSignIn sessions;

	private final AppProperties app;

	private final UserService users;

	@Override
	public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
			Authentication authentication) throws IOException {
		SignInResult result = signIn.signIn(profileOf((OAuth2User) authentication.getPrincipal()),
				takeInviteToken(request));
		String newsletterLocale = takeNewsletterOptIn(request);
		boolean consentCookie = takeConsentCookie(request, response);
		String returnPath = takeReturnPath(request);
		switch (result) {
			case SignInResult.SignedIn signedIn -> {
				// The sign-up box is consent from sign-up, and only for the account this sign-in created: ticking it
				// and then signing in to an existing account changes nothing.
				if (signedIn.created() && (consentCookie || newsletterLocale != null)) {
					users.setMarketingConsent(signedIn.user(), true, ConsentSource.SIGNUP);
					if (newsletterLocale != null) {
						users.updatePreferences(signedIn.user(), true, newsletterLocale);
					}
				}
				sessions.signIn(signedIn.user().id(), signedIn.user().role().key(), request, response);
				// A first Google sign-in lands on /?welcome=1: the web sends the new member back to the page they signed
				// up from (sob_next cookie) or, without one, to the welcome step. An older web ignores the parameter.
				response.sendRedirect(app.baseUrl()
						+ (signedIn.created() ? WELCOME_PATH : returnPath != null ? returnPath : "/"));
			}
			case Rejected rejected -> {
				signOut(request);
				response.sendRedirect(app.baseUrl() + rejectionPath(rejected));
			}
		}
	}

	static GoogleProfile profileOf(OAuth2User google) {
		return new GoogleProfile(google.getAttribute("sub"), google.getAttribute("email"), google.getAttribute("name"),
				google.getAttribute("picture"), Boolean.TRUE.equals(google.getAttribute("email_verified")));
	}

	private static String takeInviteToken(HttpServletRequest request) {
		HttpSession session = request.getSession(false);
		if (session == null) {
			return null;
		}
		Object token = session.getAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE);
		session.removeAttribute(AuthController.INVITE_TOKEN_ATTRIBUTE);
		return token instanceof String value ? value : null;
	}

	/**
	 * The web sets {@value #CONSENT_COOKIE}=1 (10 minutes) when the Google button is clicked with the marketing box
	 * ticked. Always cleared here, whatever the outcome.
	 */
	private static boolean takeConsentCookie(HttpServletRequest request, HttpServletResponse response) {
		Cookie[] cookies = request.getCookies();
		if (cookies == null) {
			return false;
		}
		for (Cookie cookie : cookies) {
			if (CONSENT_COOKIE.equals(cookie.getName())) {
				Cookie clear = new Cookie(CONSENT_COOKIE, "");
				clear.setPath("/");
				clear.setMaxAge(0);
				response.addCookie(clear);
				return "1".equals(cookie.getValue());
			}
		}
		return false;
	}

	/** A fixed return path set by {@code /api/auth/login?then=...}, or null. */
	private static String takeReturnPath(HttpServletRequest request) {
		HttpSession session = request.getSession(false);
		if (session == null) {
			return null;
		}
		Object path = session.getAttribute(AuthController.RETURN_ATTRIBUTE);
		session.removeAttribute(AuthController.RETURN_ATTRIBUTE);
		return path instanceof String value ? value : null;
	}

	/** The locale of a pending newsletter opt-in, or null if the box was not ticked. */
	private static String takeNewsletterOptIn(HttpServletRequest request) {
		HttpSession session = request.getSession(false);
		if (session == null) {
			return null;
		}
		boolean optIn = Boolean.TRUE.equals(session.getAttribute(AuthController.NOTIFY_ATTRIBUTE));
		Object locale = session.getAttribute(AuthController.LOCALE_ATTRIBUTE);
		session.removeAttribute(AuthController.NOTIFY_ATTRIBUTE);
		session.removeAttribute(AuthController.LOCALE_ATTRIBUTE);
		return optIn ? (locale instanceof String value ? value : "vi") : null;
	}

	private static String rejectionPath(Rejected rejected) {
		return switch (rejected.reason()) {
			case DISABLED -> "/?login=disabled";
			case ACCOUNT_CONFLICT -> "/?login=failed";
			case INVITE_REQUIRED -> "/?login=invite_required";
			case INVITE_INVALID -> "/invite/" + rejected.inviteToken() + "?error=invite_invalid";
			case EMAIL_MISMATCH -> "/invite/" + rejected.inviteToken() + "?error=email_mismatch";
		};
	}

	/** The security context was already stored in the session; drop both. */
	private static void signOut(HttpServletRequest request) {
		SecurityContextHolder.clearContext();
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
	}

}
