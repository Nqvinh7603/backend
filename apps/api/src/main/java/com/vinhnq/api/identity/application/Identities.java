package com.vinhnq.api.identity.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.credentials.application.CredentialService;
import com.vinhnq.api.identity.domain.GithubProfile;
import com.vinhnq.api.identity.domain.LinkOutcome;
import com.vinhnq.api.identity.domain.LinkedIdentity;
import com.vinhnq.api.identity.persistence.IdentityRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Linked sign-in identities (today GitHub). Linking rules: one GitHub account belongs to at most one member and a member
 * has at most one GitHub account; an account linked elsewhere is never moved. Disconnecting needs another way in
 * (Google, or a verified password), so nobody locks themselves out. Every link and unlink is audited.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class Identities {

	public static final String AUDIT_LINK = "identity.github.link";

	public static final String AUDIT_UNLINK = "identity.github.unlink";

	private final IdentityRepository identities;

	private final UserService users;

	private final CredentialService credentials;

	private final AuditService audit;

	/** The member's GitHub login (e.g. to invite them to a repository or show it on a profile), if linked. */
	@Transactional(readOnly = true)
	public Optional<String> githubUsername(long userId) {
		return identities.find(userId, LinkedIdentity.GITHUB).map(LinkedIdentity::username);
	}

	@Transactional(readOnly = true)
	public Optional<LinkedIdentity> github(long userId) {
		return identities.find(userId, LinkedIdentity.GITHUB);
	}

	/** The member this GitHub account signs in to. */
	@Transactional(readOnly = true)
	public Optional<Long> userIdForGithub(String githubId) {
		return identities.findByProviderId(LinkedIdentity.GITHUB, githubId).map(LinkedIdentity::userId);
	}

	/**
	 * Whether we know the member owns their email: Google (Google proved it), a password whose link was clicked, or a
	 * linked identity that proved that address.
	 */
	@Transactional(readOnly = true)
	public boolean emailVerified(AppUser user) {
		return user.hasGoogle() || credentials.hasVerifiedPassword(user.id())
				|| identities.hasVerifiedIdentity(user.id());
	}

	/** Whether the member could still sign in without their GitHub account. */
	@Transactional(readOnly = true)
	public boolean hasOtherSignIn(AppUser user) {
		return user.hasGoogle() || credentials.hasVerifiedPassword(user.id());
	}

	/**
	 * Links {@code github} to the member. {@code via} is {@code signin} (automatic, same verified email) or
	 * {@code settings} ("Connect GitHub" while signed in). The identity proves the member's email only when GitHub's
	 * primary verified address is that email.
	 */
	@Transactional
	public LinkOutcome linkGithub(AppUser user, GithubProfile github, String via) {
		identities.lockUser(user.id());
		Optional<LinkedIdentity> owner = identities.findByProviderId(LinkedIdentity.GITHUB, github.id());
		if (owner.isPresent()) {
			if (owner.get().userId() != user.id()) {
				return LinkOutcome.TAKEN;
			}
			refreshGithub(github);
			return LinkOutcome.LINKED;
		}
		if (identities.find(user.id(), LinkedIdentity.GITHUB).isPresent()) {
			return LinkOutcome.ALREADY_LINKED;
		}
		if (!identities.insert(user.id(), LinkedIdentity.GITHUB, github.id(), github.login(), github.avatarUrl(),
				github.hasVerifiedEmail(user.email()))) {
			// Lost a race with a concurrent link: report what won.
			return identities.findByProviderId(LinkedIdentity.GITHUB, github.id())
				.filter(winner -> winner.userId() == user.id())
				.isPresent() ? LinkOutcome.LINKED : LinkOutcome.TAKEN;
		}
		audit.record(user.id(), AUDIT_LINK, "user:" + user.id(), Map.of("username", github.login(), "via", via));
		return LinkOutcome.LINKED;
	}

	/** GitHub login and avatar as of this sign-in. */
	@Transactional
	public void refreshGithub(GithubProfile github) {
		identities.refresh(LinkedIdentity.GITHUB, github.id(), github.login(), github.avatarUrl());
	}

	/**
	 * Disconnects the member's GitHub account: 404 when none is linked, 409 when it is their only way to sign in
	 * (set a password or sign in with Google first).
	 */
	@Transactional
	public void unlinkGithub(long userId) {
		identities.lockUser(userId);
		AppUser user = users.requireById(userId);
		LinkedIdentity linked = identities.find(userId, LinkedIdentity.GITHUB)
			.orElseThrow(() -> new NotFoundException("No GitHub account is linked"));
		if (!hasOtherSignIn(user)) {
			throw new ConflictException("GitHub is your only way to sign in: set a password or link Google first");
		}
		identities.delete(userId, LinkedIdentity.GITHUB);
		audit.record(userId, AUDIT_UNLINK, "user:" + userId, Map.of("username", linked.username()));
	}

}
