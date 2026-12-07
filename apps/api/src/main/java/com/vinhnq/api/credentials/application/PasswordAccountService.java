package com.vinhnq.api.credentials.application;

import com.vinhnq.api.credentials.domain.LoginCandidate;
import com.vinhnq.api.credentials.domain.LoginOutcome;
import com.vinhnq.api.credentials.domain.PasswordPolicy;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.shared.domain.GoneException;
import com.vinhnq.api.user.domain.AppUser;
import io.micrometer.observation.annotation.Observed;
import java.util.Locale;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Password account use cases. Deliberately not transactional: bcrypt (~0.25 s at cost 12) runs between the short
 * transactions in {@link CredentialService}, so a login never holds one of the 5 pooled connections while hashing.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PasswordAccountService {

	private final CredentialService credentials;

	private final PasswordHasher hasher;

	/**
	 * @param marketingConsent the "vouchers, Pro offers and new posts by email" box on the sign-up form (unticked
	 * by default; the older "new posts" box counts the same)
	 */
	public void register(String rawEmail, String password, String name, MailLocale locale, boolean marketingConsent) {
		String email = normalize(rawEmail);
		PasswordPolicy.check(password, email);
		credentials.register(email, name.strip(), hasher.hash(password), locale, marketingConsent);
	}

	/**
	 * Every unknown email or wrong password costs one bcrypt check and one failed-attempt row, and gets the same
	 * answer. Unverified / disabled are only revealed to someone who knows the password.
	 */
	@Observed(name = "auth.password.login", contextualName = "password-login")
	public LoginOutcome login(String rawEmail, String password, String ip) {
		String email = normalize(rawEmail);
		if (credentials.isLoginRateLimited(email, ip)) {
			return new LoginOutcome.RateLimited();
		}
		Optional<LoginCandidate> candidate = credentials.findLoginCandidate(email);
		String storedHash = candidate.map(c -> c.credential().passwordHash()).orElse(null);
		if (!hasher.matches(password, storedHash)) {
			credentials.recordLoginAttempt(email, ip, false);
			return new LoginOutcome.InvalidCredentials();
		}
		credentials.recordLoginAttempt(email, ip, true);
		LoginCandidate account = candidate.orElseThrow();
		if (!account.credential().isVerified()) {
			return new LoginOutcome.Unverified();
		}
		if (!account.user().isActive()) {
			return new LoginOutcome.Disabled();
		}
		String newHash = hasher.needsRehash(storedHash) ? hasher.hash(password) : null;
		AppUser user = credentials.completeLogin(account.user(), newHash);
		return new LoginOutcome.Success(user);
	}

	/** What {@link #confirmPassword} found. */
	public enum PasswordCheck {

		CONFIRMED, WRONG, RATE_LIMITED

	}

	/**
	 * Re-authentication of a signed-in member before a sensitive action (account deletion): the password of their own
	 * account, under the same failed-attempt limits as the login form (a wrong password counts as a failed login).
	 */
	public PasswordCheck confirmPassword(String rawEmail, String password, String ip) {
		String email = normalize(rawEmail);
		if (credentials.isLoginRateLimited(email, ip)) {
			return PasswordCheck.RATE_LIMITED;
		}
		String storedHash = credentials.findLoginCandidate(email)
			.map(c -> c.credential().passwordHash())
			.orElse(null);
		boolean matches = hasher.matches(password == null ? "" : password, storedHash);
		credentials.recordLoginAttempt(email, ip, matches);
		return matches ? PasswordCheck.CONFIRMED : PasswordCheck.WRONG;
	}

	public void resetPassword(String token, String password) {
		String email = credentials.emailForResetToken(token)
			.orElseThrow(() -> new GoneException("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"));
		PasswordPolicy.check(password, email);
		credentials.resetPassword(token, hasher.hash(password));
	}

	public void resendVerification(String rawEmail, MailLocale locale) {
		credentials.resendVerification(normalize(rawEmail), locale);
	}

	public void forgotPassword(String rawEmail, MailLocale locale) {
		credentials.forgotPassword(normalize(rawEmail), locale);
	}

	private static String normalize(String email) {
		return email.strip().toLowerCase(Locale.ROOT);
	}

}
