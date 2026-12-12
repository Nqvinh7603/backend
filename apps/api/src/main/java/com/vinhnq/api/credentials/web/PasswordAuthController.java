package com.vinhnq.api.credentials.web;

import com.vinhnq.api.credentials.application.CredentialService;
import com.vinhnq.api.credentials.application.PasswordAccountService;
import com.vinhnq.api.credentials.domain.LoginOutcome;
import com.vinhnq.api.credentials.domain.VerifyOutcome;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.rbac.domain.RoleSummary;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.AuthPaths;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionSignIn;
import com.vinhnq.api.turnstile.application.TurnstileVerifier;
import com.vinhnq.api.turnstile.domain.TurnstileAction;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Email + password accounts. All endpoints are public; unsafe ones still need the CSRF header. Login, register,
 * resend and forgot first pass the Turnstile check (when configured), before any account lookup or attempt counter.
 */
@RestController
@Tag(name = "Auth", description = "Email + password accounts")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class PasswordAuthController {

	static final String INVALID_CREDENTIALS = "Email hoặc mật khẩu không đúng";

	private final PasswordAccountService accounts;

	private final CredentialService credentials;

	private final SessionSignIn sessions;

	private final AppProperties app;

	private final TurnstileVerifier turnstile;

	private final com.vinhnq.api.shared.ratelimit.RateLimiter rateLimiter;

	/** Burst cap per client IP (Redis token bucket); the per-account failure lockout stays in Postgres. */
	static final com.vinhnq.api.shared.ratelimit.RateLimiter.Limit LOGIN_LIMIT = new com.vinhnq.api.shared.ratelimit.RateLimiter.Limit(
			"login", 20, java.time.Duration.ofMinutes(5));

	@Operation(summary = "Create a password account and email a verification link")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"email": "nam@example.com", "password": "correct horse battery", "name": "Nam", "locale": "vi"}""")))
	@PostMapping(AuthPaths.REGISTER)
	@ResponseStatus(HttpStatus.ACCEPTED)
	void register(@Valid @RequestBody RegisterRequest body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
			HttpServletRequest request) {
		turnstile.require(body.turnstileToken(), TurnstileAction.SIGNUP, ClientIp.of(request));
		accounts.register(body.email(), body.password(), body.name(), MailLocale.resolve(body.locale(), acceptLanguage),
				Boolean.TRUE.equals(body.marketingConsent()) || Boolean.TRUE.equals(body.notifyNewPosts()));
	}

	/**
	 * Target of the email link: verifies the address and sends the browser to the login screen with a "verified"
	 * notice. It does not sign in: a GET link that opens a session lets anyone who registers an account send the link
	 * to someone else and sign them into that account (login CSRF).
	 */
	@GetMapping(AuthPaths.VERIFY)
	ResponseEntity<Void> verify(@RequestParam(required = false) String token) {
		String target = switch (credentials.verify(token)) {
			case VerifyOutcome.Verified verified -> "/login/?verified=1";
			case VerifyOutcome.Disabled disabled -> "/?login=disabled";
			case VerifyOutcome.Invalid invalid -> "/login/?error=verify_invalid";
		};
		return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(app.baseUrl() + target)).build();
	}

	@PostMapping(AuthPaths.VERIFY_RESEND)
	@ResponseStatus(HttpStatus.ACCEPTED)
	void resend(@Valid @RequestBody EmailRequest body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
			HttpServletRequest request) {
		turnstile.require(body.turnstileToken(), TurnstileAction.RESEND_VERIFICATION, ClientIp.of(request));
		accounts.resendVerification(body.email(), MailLocale.resolve(body.locale(), acceptLanguage));
	}

	@Operation(summary = "Sign in with email and password (sets the SESSION cookie)")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"email": "nam@example.com", "password": "correct horse battery"}""")))
	@PostMapping(AuthPaths.LOGIN)
	ResponseEntity<?> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		String ip = ClientIp.of(request);
		rateLimiter.require(LOGIN_LIMIT, ip);
		turnstile.require(body.turnstileToken(), TurnstileAction.LOGIN, ip);
		return switch (accounts.login(body.email(), body.password(), ip)) {
			case LoginOutcome.Success success -> {
				AppUser user = success.user();
				sessions.signIn(user.id(), user.role().key(), request, response);
				yield ResponseEntity.ok(Map.of("user", LoginUser.from(user)));
			}
			case LoginOutcome.InvalidCredentials invalid ->
				problem(HttpStatus.UNAUTHORIZED, "invalid_credentials", INVALID_CREDENTIALS);
			case LoginOutcome.Unverified unverified -> problem(HttpStatus.FORBIDDEN, "unverified",
					"Email chưa được xác nhận; hãy mở liên kết trong email hoặc gửi lại");
			case LoginOutcome.Disabled disabled ->
				problem(HttpStatus.FORBIDDEN, "disabled", "Tài khoản đã bị khoá");
			case LoginOutcome.RateLimited limited -> problem(HttpStatus.TOO_MANY_REQUESTS, "rate_limited",
					"Đăng nhập sai quá nhiều lần, hãy thử lại sau ít phút");
		};
	}

	private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String code, String detail) {
		return ResponseEntity.status(status)
			.contentType(MediaType.APPLICATION_PROBLEM_JSON)
			.body(Problems.of(status, code, detail));
	}

	@PostMapping(AuthPaths.PASSWORD_FORGOT)
	@ResponseStatus(HttpStatus.ACCEPTED)
	void forgot(@Valid @RequestBody EmailRequest body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
			HttpServletRequest request) {
		turnstile.require(body.turnstileToken(), TurnstileAction.FORGOT_PASSWORD, ClientIp.of(request));
		accounts.forgotPassword(body.email(), MailLocale.resolve(body.locale(), acceptLanguage));
	}

	@PostMapping(AuthPaths.PASSWORD_RESET)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void reset(@Valid @RequestBody ResetRequest body) {
		accounts.resetPassword(body.token(), body.password());
	}

	record RegisterRequest(@NotBlank @Email @Size(max = 320) String email, @NotNull @Size(max = 200) String password,
			@NotBlank @Size(max = 100) String name, @Pattern(regexp = "vi|en") String locale, Boolean notifyNewPosts,
			@Size(max = 4096) String turnstileToken, Boolean marketingConsent) {
	}

	record EmailRequest(@NotBlank @Email @Size(max = 320) String email, @Pattern(regexp = "vi|en") String locale,
			@Size(max = 4096) String turnstileToken) {
	}

	record LoginRequest(@NotBlank @Size(max = 320) String email, @NotNull @Size(max = 200) String password,
			@Size(max = 4096) String turnstileToken) {
	}

	record ResetRequest(@NotBlank @Size(max = 100) String token, @NotNull @Size(max = 200) String password) {
	}

	record LoginUser(long id, String email, String name, String avatarUrl, RoleSummary role, UserStatus status,
			boolean hasPassword, boolean hasGoogle) {

		static LoginUser from(AppUser u) {
			return new LoginUser(u.id(), u.email(), u.name(), u.avatarUrl(), u.role(), u.status(), u.hasPassword(),
					u.hasGoogle());
		}

	}

}
