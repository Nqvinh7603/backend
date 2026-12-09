package com.vinhnq.api.credentials.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.credentials.domain.Credential;
import com.vinhnq.api.credentials.domain.LoginCandidate;
import com.vinhnq.api.credentials.domain.LoginLimits;
import com.vinhnq.api.credentials.domain.TokenPurpose;
import com.vinhnq.api.credentials.domain.VerifyOutcome;
import com.vinhnq.api.credentials.persistence.CredentialRepository;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.settings.application.SettingsService;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.GoneException;
import com.vinhnq.api.shared.domain.SecretToken;
import com.vinhnq.api.shared.security.SessionTerminator;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional steps of password accounts. Password hashing happens before these are called (see
 * {@link PasswordAccountService}) so no database connection is held during bcrypt.
 */
@Service
public class CredentialService {

	/** Same answer whether the email has a Google account, a password, or both. */
	static final String ALREADY_REGISTERED = "Email này đã được đăng ký. Hãy kiểm tra hộp thư, đăng nhập, "
			+ "hoặc dùng “Quên mật khẩu” để đặt mật khẩu.";

	private final CredentialRepository credentials;

	private final UserService users;

	private final InviteService invites;

	private final SettingsService settings;

	private final MailService mail;

	private final MailComposer composer;

	private final AuditService audit;

	private final SessionTerminator sessions;

	private final AppProperties app;

	private final LoginLimits limits;

	CredentialService(CredentialRepository credentials, UserService users, InviteService invites,
			SettingsService settings, MailService mail, MailComposer composer, AuditService audit,
			SessionTerminator sessions,
			AppProperties app, LoginProperties login) {
		this.limits = login.limits();
		this.credentials = credentials;
		this.users = users;
		this.invites = invites;
		this.settings = settings;
		this.mail = mail;
		this.composer = composer;
		this.audit = audit;
		this.sessions = sessions;
		this.app = app;
	}

	/**
	 * New account, or a fresh password + link for an account that never verified. Anything else with this email
	 * (Google account, verified password, disabled user) is 409 with one generic message.
	 */
	@Transactional
	public void register(String email, String name, String passwordHash, MailLocale locale,
			boolean marketingConsent) {
		Optional<AppUser> existing = users.findByEmail(email);
		if (existing.isPresent()) {
			reRegisterUnverified(existing.get(), name, passwordHash, locale, marketingConsent);
			return;
		}
		if (settings.signupMode() == SignupMode.INVITE_ONLY && invites.findPendingForEmail(email).isEmpty()
				&& !users.isOwnerEmail(email)) {
			throw new ForbiddenException("Hiện chỉ người được mời mới đăng ký được");
		}
		AppUser user = users.createPasswordUser(email, name, locale.tag(), marketingConsent);
		credentials.save(user.id(), passwordHash, false);
		sendVerification(user, locale);
	}

	/** Consumes the link, verifies the email, applies a pending invite and owner bootstrap. */
	@Transactional
	public VerifyOutcome verify(String rawToken) {
		Optional<AppUser> user = consume(rawToken, TokenPurpose.VERIFY_EMAIL).flatMap(users::findById);
		if (user.isEmpty()) {
			return new VerifyOutcome.Invalid();
		}
		if (!user.get().isActive()) {
			return new VerifyOutcome.Disabled();
		}
		credentials.markVerified(user.get().id());
		users.emailVerified(user.get().id());
		AppUser verified = user.get();
		Optional<Invite> invite = invites.findPendingForEmail(verified.email());
		if (invite.isPresent()) {
			verified = invites.accept(invite.get(), verified);
		}
		verified = users.promoteIfOwner(verified, verified.email());
		return new VerifyOutcome.Verified(users.recordLogin(verified));
	}

	/** Silently does nothing unless the email has an active, unverified password account. */
	@Transactional
	public void resendVerification(String email, MailLocale locale) {
		users.findByEmail(email)
			.filter(AppUser::isActive)
			.filter(u -> credentials.find(u.id()).filter(c -> !c.isVerified()).isPresent())
			.ifPresent(u -> sendVerification(u, locale));
	}

	/** Silently does nothing unless the email belongs to an active account (Google-only accounts included). */
	@Transactional
	public void forgotPassword(String email, MailLocale locale) {
		Optional<AppUser> user = users.findByEmail(email).filter(AppUser::isActive);
		if (user.isEmpty() || throttled(user.get().email(), MailKinds.RESET_PASSWORD)) {
			return;
		}
		SecretToken token = credentials.issueToken(user.get().id(), TokenPurpose.RESET_PASSWORD);
		String link = app.baseUrl() + "/reset-password/?token=" + token.value();
		mail.enqueue(composer.resetPassword(locale, user.get().email(), user.get().name(), link,
				TokenPurpose.RESET_PASSWORD.ttl()));
	}

	/** Email of the user a reset token belongs to (for the password policy), without using it up. */
	@Transactional(readOnly = true)
	public Optional<String> emailForResetToken(String rawToken) {
		if (!SecretToken.isWellFormed(rawToken)) {
			return Optional.empty();
		}
		return credentials.peekToken(new SecretToken(rawToken), TokenPurpose.RESET_PASSWORD)
			.flatMap(users::findById)
			.map(AppUser::email);
	}

	/**
	 * Sets the password (which also proves the email, so it counts as verified) and signs the user out everywhere.
	 */
	@Transactional
	public void resetPassword(String rawToken, String passwordHash) {
		long userId = consume(rawToken, TokenPurpose.RESET_PASSWORD)
			.orElseThrow(() -> new GoneException("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"));
		credentials.save(userId, passwordHash, true);
		credentials.invalidateTokens(userId, TokenPurpose.VERIFY_EMAIL);
		audit.record(userId, "password.reset", "user:" + userId, Map.of());
		sessions.terminateAll(userId);
	}

	@Transactional(readOnly = true)
	public boolean isLoginRateLimited(String email, String ip) {
		Instant since = Instant.now().minus(limits.window());
		return limits.exceeded(credentials.failuresByEmailAndIpSince(email, ip, since),
				credentials.failuresByIpSince(ip, since), credentials.failuresByEmailSince(email, since));
	}

	@Transactional(readOnly = true)
	public Optional<LoginCandidate> findLoginCandidate(String email) {
		return users.findByEmail(email)
			.flatMap(u -> credentials.find(u.id()).map(c -> new LoginCandidate(u, c)));
	}

	@Transactional
	public void recordLoginAttempt(String email, String ip, boolean success) {
		credentials.recordAttempt(email, ip, success);
	}

	/** @param newHash a re-hashed password when the stored hash uses outdated parameters, else null */
	@Transactional
	public AppUser completeLogin(AppUser user, String newHash) {
		if (newHash != null) {
			credentials.rehash(user.id(), newHash);
		}
		return users.recordLogin(users.promoteIfOwner(user, user.email()));
	}

	/** The member has a password whose email link was clicked (or that was set by a reset link): a working sign-in. */
	@Transactional(readOnly = true)
	public boolean hasVerifiedPassword(long userId) {
		return credentials.find(userId).filter(Credential::isVerified).isPresent();
	}

	/** Google proved the email: an unverified password someone else may have set must not survive the link. */
	@Transactional
	public void discardUnverified(long userId) {
		credentials.deleteUnverified(userId);
	}

	@Transactional
	public int purgeExpired() {
		Instant now = Instant.now();
		return credentials.purge(now.minus(Duration.ofDays(1)), now.minus(Duration.ofDays(7)));
	}

	private void reRegisterUnverified(AppUser user, String name, String passwordHash, MailLocale locale,
			boolean marketingConsent) {
		Optional<Credential> credential = credentials.find(user.id());
		boolean unverifiedPasswordOnly = user.isActive() && !user.hasGoogle() && credential.isPresent()
				&& !credential.get().isVerified();
		if (!unverifiedPasswordOnly) {
			throw new ConflictException(ALREADY_REGISTERED);
		}
		credentials.save(user.id(), passwordHash, false);
		users.rename(user, name);
		if (marketingConsent) {
			users.setMarketingConsent(user, true, ConsentSource.SIGNUP);
		}
		users.updatePreferences(user, marketingConsent, locale.tag());
		sendVerification(user, locale);
	}

	private void sendVerification(AppUser user, MailLocale locale) {
		if (throttled(user.email(), MailKinds.VERIFY_EMAIL)) {
			return;
		}
		SecretToken token = credentials.issueToken(user.id(), TokenPurpose.VERIFY_EMAIL);
		String link = app.baseUrl() + "/api/auth/verify?token=" + token.value();
		mail.enqueue(composer.verifyEmail(locale, user.email(), user.name(), link,
				TokenPurpose.VERIFY_EMAIL.ttl()));
	}

	private boolean throttled(String email, String kind) {
		return mail.isThrottled(email, kind, limits.mailsPerWindow(), limits.window());
	}

	private Optional<Long> consume(String rawToken, TokenPurpose purpose) {
		if (!SecretToken.isWellFormed(rawToken)) {
			return Optional.empty();
		}
		return credentials.consumeToken(new SecretToken(rawToken), purpose);
	}

}
