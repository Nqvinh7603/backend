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

	private final AppProperties app;

	AuthController(AppProperties app) {
		this.app = app;
	}

	/**
	 * The only /api endpoint that redirects: starts the Google authorization code flow. With {@code invite}, the
	 * token is kept in the session and applied when Google sends the user back.
	 */
	@GetMapping(AuthPaths.LOGIN)
	ResponseEntity<Void> login(@RequestParam(required = false) String invite, HttpServletRequest request) {
		if (invite != null) {
			if (!InviteToken.isWellFormed(invite)) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Malformed invite token");
			}
			request.getSession().setAttribute(INVITE_TOKEN_ATTRIBUTE, invite);
		}
		URI google = URI.create(app.baseUrl() + AuthPaths.AUTHORIZATION_BASE + "/google");
		return ResponseEntity.status(HttpStatus.FOUND).location(google).build();
	}

}
