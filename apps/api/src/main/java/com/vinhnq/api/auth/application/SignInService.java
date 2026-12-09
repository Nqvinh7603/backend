package com.vinhnq.api.auth.application;

import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.auth.domain.SignInResult.Reason;
import com.vinhnq.api.auth.domain.SignInResult.Rejected;
import com.vinhnq.api.auth.domain.SignInResult.SignedIn;
import com.vinhnq.api.credentials.application.CredentialService;
import com.vinhnq.api.identity.application.Identities;
import com.vinhnq.api.identity.domain.GithubProfile;
import com.vinhnq.api.identity.domain.LinkOutcome;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.settings.application.SettingsService;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import io.micrometer.observation.annotation.Observed;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Decides what a successful Google login means for us. Rules, in order: a verified Google email that matches a
 * password account without Google links to it (an unverified password is discarded, since Google just proved who
 * owns the email); disabled users are rejected; a login that came from an invite link needs that invite to be
 * pending and addressed to the verified Google email; without a link, a pending invite for the verified email is
 * used; in INVITE_ONLY mode a new account needs an invite or an owner email. Owner emails are (re)promoted to OWNER
 * on every login; invites never lower a role.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SignInService {

	private final UserService users;

	private final InviteService invites;

	private final SettingsService settings;

	private final CredentialService credentials;

	private final Identities identities;

	/** @param inviteToken token from the invite link, or null */
	@Transactional
	@Observed(name = "auth.google.signin", contextualName = "google-sign-in")
	public SignInResult signIn(GoogleProfile google, String inviteToken) {
		Optional<AppUser> existing = users.findBySub(google.sub());
		if (existing.isEmpty() && google.email() != null) {
			Optional<AppUser> sameEmail = users.findByEmail(google.email());
			if (sameEmail.isPresent() && !canLink(google, sameEmail.get())) {
				return new Rejected(Reason.ACCOUNT_CONFLICT, inviteToken);
			}
			existing = sameEmail.map(account -> link(account, google));
		}
		if (existing.isPresent() && !existing.get().isActive()) {
			return new Rejected(Reason.DISABLED, inviteToken);
		}
		Optional<Invite> invite;
		if (inviteToken != null) {
			invite = invites.findPending(inviteToken);
			if (invite.isEmpty()) {
				return new Rejected(Reason.INVITE_INVALID, inviteToken);
			}
			if (!google.hasVerifiedEmail(invite.get().email())) {
				return new Rejected(Reason.EMAIL_MISMATCH, inviteToken);
			}
		}
		else {
			invite = google.emailVerified() ? invites.findPendingForEmail(google.email()) : Optional.empty();
		}
		boolean owner = users.isOwnerEmail(verifiedEmail(google));
		if (existing.isEmpty() && !owner && invite.isEmpty() && settings.signupMode() == SignupMode.INVITE_ONLY) {
			return new Rejected(Reason.INVITE_REQUIRED, null);
		}
		return new SignedIn(complete(google, invite), existing.isEmpty());
	}

	/**
	 * GitHub sign-in. Rules, in order: a linked GitHub id signs in its member; otherwise GitHub must have given a
	 * primary <em>verified</em> email (else {@code EMAIL_UNVERIFIED}); an account with that email is linked
	 * automatically only when its email is verified on our side too (Google, verified password, or a verifying
	 * identity) and it has no other GitHub account (else {@code LINK_REQUIRED}: sign in the usual way and link from the
	 * settings); no account: a new verified one, under the same signup mode, invite and owner rules as Google.
	 *
	 * @param inviteToken token from the invite link, or null
	 */
	@Transactional
	@Observed(name = "auth.github.signin", contextualName = "github-sign-in")
	public SignInResult signIn(GithubProfile github, String inviteToken) {
		Optional<AppUser> existing = identities.userIdForGithub(github.id()).flatMap(users::findById);
		boolean linkNow = false;
		if (existing.isEmpty()) {
			if (github.verifiedEmail() == null) {
				return new Rejected(Reason.EMAIL_UNVERIFIED, inviteToken);
			}
			existing = users.findByEmail(github.verifiedEmail());
			if (existing.isPresent()) {
				if (!identities.emailVerified(existing.get()) || identities.github(existing.get().id()).isPresent()) {
					return new Rejected(Reason.LINK_REQUIRED, inviteToken);
				}
				linkNow = true;
			}
		}
		if (existing.isPresent() && !existing.get().isActive()) {
			return new Rejected(Reason.DISABLED, inviteToken);
		}
		Optional<Invite> invite;
		if (inviteToken != null) {
			invite = invites.findPending(inviteToken);
			if (invite.isEmpty()) {
				return new Rejected(Reason.INVITE_INVALID, inviteToken);
			}
			// The invite's address must be GitHub's verified email and, for an existing member, their own email.
			if (!github.hasVerifiedEmail(invite.get().email())
					|| existing.isPresent() && !github.hasVerifiedEmail(existing.get().email())) {
				return new Rejected(Reason.EMAIL_MISMATCH, inviteToken);
			}
		}
		else {
			boolean emailIsAccount = existing.isEmpty() || github.hasVerifiedEmail(existing.get().email());
			invite = github.verifiedEmail() != null && emailIsAccount
					? invites.findPendingForEmail(github.verifiedEmail()) : Optional.empty();
		}
		boolean owner = users.isOwnerEmail(github.verifiedEmail());
		if (existing.isEmpty() && !owner && invite.isEmpty() && settings.signupMode() == SignupMode.INVITE_ONLY) {
			return new Rejected(Reason.INVITE_REQUIRED, null);
		}
		AppUser user;
		if (existing.isPresent()) {
			if (linkNow) {
				if (identities.linkGithub(existing.get(), github, "signin") != LinkOutcome.LINKED) {
					return new Rejected(Reason.LINK_REQUIRED, inviteToken);
				}
				// Both sides proved this email: an unverified password someone else may have set must not survive.
				credentials.discardUnverified(existing.get().id());
			}
			else {
				identities.refreshGithub(github);
			}
			user = users.recordLogin(existing.get());
		}
		else {
			user = users.createVerifiedUser(github.verifiedEmail(), github.displayName(), github.avatarUrl());
			if (identities.linkGithub(user, github, "signin") != LinkOutcome.LINKED) {
				throw new IllegalStateException("GitHub account " + github.id() + " was linked concurrently");
			}
		}
		if (invite.isPresent()) {
			user = invites.accept(invite.get(), user);
		}
		// Owner bootstrap only when GitHub's verified email is this account's email.
		AppUser signedIn = github.hasVerifiedEmail(user.email()) ? users.promoteIfOwner(user, github.verifiedEmail())
				: user;
		return new SignedIn(signedIn, existing.isEmpty());
	}

	private static boolean canLink(GoogleProfile google, AppUser account) {
		return google.emailVerified() && !account.hasGoogle();
	}

	private AppUser link(AppUser account, GoogleProfile google) {
		users.linkGoogle(account, google.sub());
		credentials.discardUnverified(account.id());
		return users.requireById(account.id());
	}

	private AppUser complete(GoogleProfile google, Optional<Invite> invite) {
		AppUser user = users.upsert(google);
		if (invite.isPresent()) {
			user = invites.accept(invite.get(), user);
		}
		return users.promoteIfOwner(user, verifiedEmail(google));
	}

	private static String verifiedEmail(GoogleProfile google) {
		return google.emailVerified() ? google.email() : null;
	}

}
