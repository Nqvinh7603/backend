package com.vinhnq.api.account.application;

import com.vinhnq.api.account.domain.AccountDeletionException;
import com.vinhnq.api.account.domain.DeletionRules;
import com.vinhnq.api.credentials.application.PasswordAccountService;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.shared.security.SessionTerminator;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Self-service account deletion ({@link DeletionRules}). Deliberately not transactional: the password check (bcrypt)
 * runs before the short erase transaction ({@link AccountEraser}), and every stored session of the account is deleted
 * after it committed.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AccountDeletionService {

	private final UserService users;

	private final PasswordAccountService passwords;

	private final AccountEraser eraser;

	private final SessionTerminator sessions;

	/**
	 * @param password the account password (password accounts), else ignored
	 * @param recentSignIn whether this session signed in within {@link DeletionRules#REAUTH_MAX_AGE} (Google-only)
	 * @throws AccountDeletionException when the confirmation, the re-authentication or the role does not allow it
	 */
	public void deleteOwnAccount(long userId, String confirmation, String password, boolean recentSignIn, String ip) {
		if (Impersonation.active()) {
			throw new AccountDeletionException(403, "impersonation_blocked", "Not while signed in as another member");
		}
		AppUser user = users.findById(userId)
			.orElseThrow(() -> new AccountDeletionException(401, "unauthenticated", "Sign in required"));
		if (!DeletionRules.confirmed(confirmation)) {
			throw new AccountDeletionException(400, AccountDeletionException.CONFIRMATION_MISMATCH,
					"Type XOA or DELETE to confirm");
		}
		if (DeletionRules.isStaff(user.role().key())) {
			throw new AccountDeletionException(409, AccountDeletionException.STAFF_ACCOUNT,
					"Owner and admin accounts must be demoted before they can be deleted");
		}
		reauthenticate(user, password, recentSignIn, ip);
		if (eraser.erase(user)) {
			sessions.terminateAll(user.id());
		}
	}

	private void reauthenticate(AppUser user, String password, boolean recentSignIn, String ip) {
		if (!user.hasPassword()) {
			if (!recentSignIn) {
				throw new AccountDeletionException(403, AccountDeletionException.REAUTH_REQUIRED,
						"Sign in with Google again, then delete within " + DeletionRules.REAUTH_MAX_AGE.toMinutes()
								+ " minutes");
			}
			return;
		}
		if (password == null || password.isEmpty()) {
			throw new AccountDeletionException(403, AccountDeletionException.WRONG_PASSWORD, "Enter your password");
		}
		switch (passwords.confirmPassword(user.email(), password, ip)) {
			case CONFIRMED -> {
			}
			case WRONG -> throw new AccountDeletionException(403, AccountDeletionException.WRONG_PASSWORD,
					"Wrong password");
			case RATE_LIMITED -> throw new AccountDeletionException(429, AccountDeletionException.RATE_LIMITED,
					"Too many attempts, try again later");
		}
	}

}
