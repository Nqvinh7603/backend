package com.vinhnq.api.account.web;

import com.vinhnq.api.account.application.AccountDeletionService;
import com.vinhnq.api.account.domain.AccountDeletionException;
import com.vinhnq.api.account.domain.DeletionRules;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code DELETE /api/me/account}: the signed-in member deletes their own account (CSRF-protected like every write).
 * 204 with every cookie of the session cleared; 400 confirmation_mismatch, 403 wrong_password / reauth_required,
 * 409 staff_account, 429 rate_limited otherwise.
 */
@RestController
@Tag(name = "Account", description = "The signed-in user")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AccountController {

	/** Cookies this API sets for a browser: the session, the CSRF token and the referrer marker of /me/invite. */
	static final List<String> COOKIES = List.of("SESSION", "XSRF-TOKEN", "sr_rr");

	private final AccountDeletionService deletions;

	private final AppProperties app;

	/** {@code confirm}: XOA or DELETE; {@code password}: required for an account with a password. */
	record DeleteBody(String confirm, String password) {
	}

	@DeleteMapping("/api/me/account")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @RequestBody(required = false) DeleteBody body,
			HttpServletRequest request, HttpServletResponse response) {
		DeleteBody input = body == null ? new DeleteBody(null, null) : body;
		boolean recent = SessionSignIn.signedInWithin(request, DeletionRules.REAUTH_MAX_AGE, Instant.now());
		deletions.deleteOwnAccount(principal.id(), input.confirm(), input.password(), recent, ClientIp.of(request));
		SecurityContextHolder.clearContext();
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
		for (String name : COOKIES) {
			ResponseCookie clear = ResponseCookie.from(name, "")
				.path("/")
				.maxAge(0)
				.httpOnly(!"XSRF-TOKEN".equals(name))
				.secure(app.cookieSecure())
				.sameSite("Lax")
				.build();
			response.addHeader(HttpHeaders.SET_COOKIE, clear.toString());
		}
		response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
	}

	@ExceptionHandler(AccountDeletionException.class)
	ProblemDetail refused(AccountDeletionException ex) {
		return Problems.of(HttpStatus.valueOf(ex.status()), ex.code(), ex.getMessage());
	}

}
