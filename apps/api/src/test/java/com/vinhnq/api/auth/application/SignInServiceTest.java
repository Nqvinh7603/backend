package com.vinhnq.api.auth.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.auth.domain.SignInResult.Reason;
import com.vinhnq.api.auth.domain.SignInResult.Rejected;
import com.vinhnq.api.auth.domain.SignInResult.SignedIn;
import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.UserStatus;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class SignInServiceTest extends IntegrationTestSupport {

	@Autowired
	SignInService signIn;

	@Autowired
	InviteService invites;

	// --- owner bootstrap

	@Test
	void givenOwnerEmailInOtherCase_whenFirstLogin_thenUserIsOwner() {
		AppUser user = signedIn(signIn.signIn(google("Owner@Example.COM"), null));

		assertThat(user.role().key()).isEqualTo("OWNER");
	}

	@Test
	void givenOwnerWasDemotedInDatabase_whenLoggingInAgain_thenOwnerIsReasserted() {
		GoogleProfile owner = google("second.owner@example.com");
		AppUser first = signedIn(signIn.signIn(owner, null));
		setRole(first.id(), SystemRole.MEMBER);

		assertThat(signedIn(signIn.signIn(owner, null)).role().key()).isEqualTo("OWNER");
	}

	@Test
	void givenOwnerEmailNotVerified_whenLogin_thenPlainMember() {
		GoogleProfile unverified = new GoogleProfile(UUID.randomUUID().toString(), "third.owner@example.com", "X",
				null, false);

		assertThat(signedIn(signIn.signIn(unverified, null)).role().key()).isEqualTo("MEMBER");
	}

	// --- signup mode

	@Test
	void givenOpenSignup_whenUnknownEmailLogsIn_thenMemberIsCreated() {
		AppUser user = signedIn(signIn.signIn(google(uniqueEmail()), null));

		assertThat(user.role().key()).isEqualTo("MEMBER");
		assertThat(user.status()).isEqualTo(UserStatus.ACTIVE);
	}

	@Test
	void givenInviteOnly_whenUnknownEmailLogsInWithoutInvite_thenRejectedAndNoUserRow() {
		setSignupMode(SignupMode.INVITE_ONLY);
		GoogleProfile stranger = google(uniqueEmail());

		assertThat(rejection(signIn.signIn(stranger, null))).isEqualTo(Reason.INVITE_REQUIRED);
		assertThat(users.findBySub(stranger.sub())).isEmpty();
	}

	@Test
	void givenInviteOnly_whenExistingUserLogsIn_thenSignedIn() {
		AppUser existing = existingUser();
		setSignupMode(SignupMode.INVITE_ONLY);

		GoogleProfile again = new GoogleProfile(existing.googleSub(), existing.email(), "Renamed", null, true);
		assertThat(signedIn(signIn.signIn(again, null)).name()).isEqualTo("Renamed");
	}

	@Test
	void givenInviteOnlyAndPendingInviteForEmail_whenLoggingInWithoutLink_thenInviteIsUsed() {
		setSignupMode(SignupMode.INVITE_ONLY);
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "EDITOR");

		AppUser user = signedIn(signIn.signIn(google(email), null));

		assertThat(user.role().key()).isEqualTo("EDITOR");
		assertThat(statusOf(invite)).isEqualTo(InviteStatus.ACCEPTED);
	}

	@Test
	void givenDisabledUser_whenLogin_thenRejectedAsDisabled() {
		AppUser user = existingUser();
		setStatus(user.id(), UserStatus.DISABLED);

		GoogleProfile same = new GoogleProfile(user.googleSub(), user.email(), "X", null, true);
		assertThat(rejection(signIn.signIn(same, null))).isEqualTo(Reason.DISABLED);
	}

	// --- invite links

	@Test
	void givenInviteLink_whenGoogleEmailMatches_thenUserGetsRoleAndInviteIsAccepted() {
		setSignupMode(SignupMode.INVITE_ONLY);
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.OWNER), email, "ADMIN");

		AppUser user = signedIn(signIn.signIn(google(email.toUpperCase()), invite.token().value()));

		assertThat(user.role().key()).isEqualTo("ADMIN");
		assertThat(statusOf(invite)).isEqualTo(InviteStatus.ACCEPTED);
		assertThat(invites.list(InviteStatus.ACCEPTED, 0, 1000).items()).anySatisfy(i -> {
			assertThat(i.invite().id()).isEqualTo(invite.invite().id());
			assertThat(i.invite().acceptedBy()).isEqualTo(user.id());
		});
		assertThat(auditRows("invite.accept", "invite:" + invite.invite().id())).isEqualTo(1);
	}

	@Test
	void givenInviteLink_whenGoogleEmailDiffers_thenRejectedAndNoUserCreated() {
		setSignupMode(SignupMode.INVITE_ONLY);
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), uniqueEmail(), "MEMBER");
		GoogleProfile someoneElse = google(uniqueEmail());

		SignInResult result = signIn.signIn(someoneElse, invite.token().value());

		assertThat(rejection(result)).isEqualTo(Reason.EMAIL_MISMATCH);
		assertThat(((Rejected) result).inviteToken()).isEqualTo(invite.token().value());
		assertThat(users.findBySub(someoneElse.sub())).isEmpty();
		assertThat(statusOf(invite)).isEqualTo(InviteStatus.PENDING);
	}

	@Test
	void givenInviteLink_whenGoogleEmailNotVerified_thenTreatedAsMismatch() {
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "MEMBER");
		GoogleProfile unverified = new GoogleProfile(UUID.randomUUID().toString(), email, "X", null, false);

		assertThat(rejection(signIn.signIn(unverified, invite.token().value()))).isEqualTo(Reason.EMAIL_MISMATCH);
	}

	@Test
	void givenExpiredInvite_whenUsed_thenRejectedAsInvalid() {
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "MEMBER");
		jdbc.update("update invite set expires_at = now() - interval '1 minute' where id = ?", invite.invite().id());

		assertThat(rejection(signIn.signIn(google(email), invite.token().value()))).isEqualTo(Reason.INVITE_INVALID);
	}

	@Test
	void givenRevokedInvite_whenUsed_thenRejectedAsInvalid() {
		String email = uniqueEmail();
		AppUser admin = existingUser(SystemRole.ADMIN);
		CreatedInvite invite = invites.create(admin, email, "MEMBER");
		invites.revoke(admin, invite.invite().id());

		assertThat(rejection(signIn.signIn(google(email), invite.token().value()))).isEqualTo(Reason.INVITE_INVALID);
	}

	@Test
	void givenAlreadyUsedInvite_whenUsedAgain_thenRejectedAsInvalid() {
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.ADMIN), email, "MEMBER");
		GoogleProfile invitee = google(email);
		signedIn(signIn.signIn(invitee, invite.token().value()));

		assertThat(rejection(signIn.signIn(invitee, invite.token().value()))).isEqualTo(Reason.INVITE_INVALID);
	}

	@Test
	void givenAdminUser_whenAcceptingMemberInvite_thenRoleIsNotDowngraded() {
		String email = uniqueEmail();
		CreatedInvite invite = invites.create(existingUser(SystemRole.OWNER), email, "MEMBER");
		GoogleProfile invitee = google(email);
		AppUser user = users.upsert(invitee);
		setRole(user.id(), SystemRole.ADMIN);

		assertThat(signedIn(signIn.signIn(invitee, invite.token().value())).role().key()).isEqualTo("ADMIN");
		assertThat(statusOf(invite)).isEqualTo(InviteStatus.ACCEPTED);
	}

	private InviteStatus statusOf(CreatedInvite invite) {
		return invites.list(null, 0, 1000)
			.items()
			.stream()
			.filter(i -> i.invite().id().equals(invite.invite().id()))
			.findFirst()
			.orElseThrow()
			.invite()
			.status(Instant.now());
	}

	private static AppUser signedIn(SignInResult result) {
		assertThat(result).isInstanceOf(SignedIn.class);
		return ((SignedIn) result).user();
	}

	private static Reason rejection(SignInResult result) {
		assertThat(result).isInstanceOf(Rejected.class);
		return ((Rejected) result).reason();
	}

}
