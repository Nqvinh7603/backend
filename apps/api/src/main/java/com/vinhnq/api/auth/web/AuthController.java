package com.vinhnq.api.auth.web;

import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.AuthPaths;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Auth", description = "Google sign-in and logout")
class AuthController {

	static final String INVITE_TOKEN_ATTRIBUTE = "inviteToken";

	/** "Email me about new posts" ticked on the sign-up or invite page before going to Google. */
	static final String NOTIFY_ATTRIBUTE = "notifyNewPosts";

	static final String LOCALE_ATTRIBUTE = "signupLocale";

	private final AppProperties app;

	AuthController(AppProperties app) {
		this.app = app;
	}

	/**
	 * The only /api endpoint that redirects: starts the Google authorization code flow. With {@code invite}, the
	 * token is kept in the session and applied when Google sends the user back. {@code notify=1} (the newsletter
	 * box on the sign-up / invite page) opts the account in after sign-in, with {@code locale} (vi|en) as its mail
	 * language.
	 */
	@GetMapping(AuthPaths.LOGIN)
	ResponseEntity<Void> login(@RequestParam(required = false) String invite,
			@RequestParam(required = false) String notify, @RequestParam(required = false) String locale,
			HttpServletRequest request) {
		if (invite != null) {
			if (!InviteToken.isWellFormed(invite)) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Malformed invite token");
			}
			request.getSession().setAttribute(INVITE_TOKEN_ATTRIBUTE, invite);
		}
		if ("1".equals(notify) || "true".equalsIgnoreCase(notify)) {
			request.getSession().setAttribute(NOTIFY_ATTRIBUTE, Boolean.TRUE);
			request.getSession().setAttribute(LOCALE_ATTRIBUTE, "en".equalsIgnoreCase(locale) ? "en" : "vi");
		}
		URI google = URI.create(app.baseUrl() + AuthPaths.AUTHORIZATION_BASE + "/google");
		return ResponseEntity.status(HttpStatus.FOUND).location(google).build();
	}

	/**
	 * Cheap session check for the web proxy before it serves a members-only page: no body, no user lookup beyond
	 * the per-request account check. Anonymous or expired sessions never reach here (401 from the entry point).
	 */
	@GetMapping(AuthPaths.SESSION)
	ResponseEntity<Void> session() {
		return ResponseEntity.noContent().header("Cache-Control", "no-store").build();
	}

}
