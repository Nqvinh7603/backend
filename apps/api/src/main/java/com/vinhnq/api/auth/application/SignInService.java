package com.vinhnq.api.auth.application;

import com.vinhnq.api.auth.domain.OwnerEmails;
import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.auth.domain.SignInResult.Reason;
import com.vinhnq.api.auth.domain.SignInResult.Rejected;
import com.vinhnq.api.auth.domain.SignInResult.SignedIn;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.settings.application.SettingsService;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.Role;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Decides what a successful Google login means for us. Rules, in order: disabled users are rejected; a login that
 * came from an invite link needs that invite to be pending and addressed to the verified Google email; without a
 * link, a pending invite for the verified email is used; in INVITE_ONLY mode a new account needs an invite or an
 * owner email. Owner emails are (re)promoted to OWNER on every login; invites never lower a role.
 */
@Service
public class SignInService {

	private final UserService users;

	private final InviteService invites;

	private final SettingsService settings;

	private final OwnerEmails owners;

	SignInService(UserService users, InviteService invites, SettingsService settings, AppProperties app) {
		this.users = users;
		this.invites = invites;
		this.settings = settings;
		this.owners = new OwnerEmails(app.ownerEmails());
	}

	/** @param inviteToken token from the invite link, or null */
	@Transactional
	public SignInResult signIn(GoogleProfile google, String inviteToken) {
		Optional<AppUser> existing = users.findBySub(google.sub());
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
		boolean owner = owners.isOwner(google);
		if (existing.isEmpty() && !owner && invite.isEmpty() && settings.signupMode() == SignupMode.INVITE_ONLY) {
			return new Rejected(Reason.INVITE_REQUIRED, null);
		}
		return new SignedIn(complete(google, owner, invite));
	}

	private AppUser complete(GoogleProfile google, boolean owner, Optional<Invite> invite) {
		AppUser user = users.upsert(google);
		if (invite.isPresent()) {
			user = invites.accept(invite.get(), user);
		}
		return owner ? users.raiseRole(user, Role.OWNER) : user;
	}

}
