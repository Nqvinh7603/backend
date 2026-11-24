package com.vinhnq.api.auth.web;

import com.vinhnq.api.auth.application.SignInService;
import com.vinhnq.api.auth.domain.SignInResult.Rejected;
import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.GoogleProfile;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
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
class LoginSuccessHandler implements AuthenticationSuccessHandler {

	private final SignInService signIn;

	private final SessionSignIn sessions;

	private final AppProperties app;

	private final UserService users;

	LoginSuccessHandler(SignInService signIn, SessionSignIn sessions, AppProperties app, UserService users) {
		this.signIn = signIn;
		this.sessions = sessions;
		this.app = app;
		this.users = users;
	}

	@Override
	public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
			Authentication authentication) throws IOException {
		SignInResult result = signIn.signIn(profileOf((OAuth2User) authentication.getPrincipal()),
				takeInviteToken(request));
		String newsletterLocale = takeNewsletterOptIn(request);
		switch (result) {
			case SignInResult.SignedIn signedIn -> {
				if (newsletterLocale != null) {
					users.updatePreferences(signedIn.user(), true, newsletterLocale);
				}
				sessions.signIn(signedIn.user().id(), signedIn.user().role().key(), request, response);
				response.sendRedirect(app.baseUrl() + "/");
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
