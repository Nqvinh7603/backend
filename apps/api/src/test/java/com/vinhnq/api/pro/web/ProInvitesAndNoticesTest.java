package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.pro.application.ProNotices;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Invites carrying Pro, and the "Pro ends in 7 days" notice. */
class ProInvitesAndNoticesTest extends ProSupport {

	@Autowired
	InviteService invites;

	@Autowired
	ProNotices notices;

	@Test
	void givenProInvite_whenAccepted_thenInviteEntitlementForThoseDays() throws Exception {
		String email = uniqueEmail();
		String body = postJson(admin(), "/api/admin/invites",
				"{\"email\":\"" + email + "\",\"role\":\"MEMBER\",\"pro\":true,\"proDays\":30}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.pro").value(true))
			.andExpect(jsonPath("$.proDays").value(30))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Invite invite = invites.findPendingForEmail(email).orElseThrow();
		assertThat(invite.id()).isEqualTo(UUID.fromString(JsonPath.read(body, "$.id")));
		AppUser user = users.upsert(google(email));
		invites.accept(invite, user);

		getAs(user, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proSource").value("INVITE"));
		Instant end = Instant.parse(read(getAs(user, "/api/me"), "$.proExpiresAt"));
		assertThat(end).isBetween(Instant.now().plus(Duration.ofDays(29)), Instant.now().plus(Duration.ofDays(31)));
		mvc.perform(get("/api/admin/invites").with(signedInAs(admin()))).andExpect(status().isOk());
	}

	@Test
	void givenInviterWithoutMembersApprove_whenInvitingWithPro_then403() throws Exception {
		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Inviter', 30) returning id",
				Long.class, "I_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_'));
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'invites.manage')", roleId);
		AppUser inviter = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, inviter.id());
		postJson(inviter, "/api/admin/invites", "{\"email\":\"" + uniqueEmail() + "\",\"role\":\"MEMBER\",\"pro\":true}")
			.andExpect(status().isForbidden());
		postJson(inviter, "/api/admin/invites", "{\"email\":\"" + uniqueEmail() + "\",\"role\":\"MEMBER\"}")
			.andExpect(status().isCreated());
	}

	@Test
	void givenProEndingInFiveDays_whenNoticesRun_thenOneMailOnce_andNoneWhenARenewalFollows() {
		AppUser ending = existingUser();
		grant(ending, Instant.now().plus(Duration.ofDays(5)));
		AppUser renewed = existingUser();
		grant(renewed, Instant.now().plus(Duration.ofDays(5)));
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) select user_id, 'PAYMENT', expires_at, expires_at + interval '90 days' from entitlement where user_id = ?", renewed.id());

		notices.sendExpiring();
		deliverMail();
		assertThat(mailbox.sentTo(ending.email())).hasSize(1);
		assertThat(mailbox.sentTo(ending.email()).getFirst().subject()).contains("hết hạn");
		assertThat(mailbox.sentTo(renewed.email())).isEmpty();
		notices.sendExpiring();
		deliverMail();
		assertThat(mailbox.sentTo(ending.email())).hasSize(1);
	}

	@Test
	void givenAdmin_thenGuardRefusesMembers() {
		AppUser member = existingUser(SystemRole.MEMBER);
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> access.requirePro(member.id()))
			.hasMessageContaining("Pro");
		assertThat(access.requirePro(proUser().id()).isPro()).isTrue();
		assertThat(access.requirePro(admin().id()).bypass()).isTrue();
	}

	@Autowired
	com.vinhnq.api.pro.application.ProAccess access;

}
