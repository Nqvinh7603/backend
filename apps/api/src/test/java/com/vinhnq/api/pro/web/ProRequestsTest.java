package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.junit.jupiter.api.Test;

/** The "Dùng thử Pro 1 ngày" flow and its admin queue (members.approve + rank rules). */
class ProRequestsTest extends ProSupport {

	private static final String ADMIN_MAIL = "contact@steelreed.com";

	private static final String WITH_PROFILE = "{\"profileUrl\":\"https://vn.linkedin.com/in/nam\"}";

	@Test
	void givenMember_whenRequesting_thenPendingAndAdminMailed_andSecondOpenRequestIsRefused() throws Exception {
		AppUser member = existingUser();
		int before = mailbox.sentTo(ADMIN_MAIL).size();
		postJson(member, "/api/pro/requests", "{\"goal\":\"Phỏng vấn senior\",\"profileUrl\":\"https://github.com/nam\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.profileUrl").value("https://github.com/nam"));
		deliverMail();
		assertThat(mailbox.sentTo(ADMIN_MAIL)).hasSize(before + 1);
		assertThat(mailbox.sentTo(ADMIN_MAIL).getLast().text()).contains(member.email()).contains("Phỏng vấn senior");

		postJson(member, "/api/pro/requests", WITH_PROFILE).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("pro_request_open"));
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.request.status").value("PENDING"))
			.andExpect(jsonPath("$.tier").value("MEMBER"));
	}

	@Test
	void givenBadInput_thenInvalid_andProMemberIsAlreadyPro_andRateLimitAfterThreeADay() throws Exception {
		AppUser member = existingUser();
		postJson(member, "/api/pro/requests", "{\"profileUrl\":\"https://evil.example/x\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("invalid_input"));
		postJson(member, "/api/pro/requests", "{\"goal\":\"no profile link\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("invalid_input"));
		postJson(member, "/api/pro/requests", "{\"goal\":\"" + "x".repeat(501) + "\"}").andExpect(status().isBadRequest());

		postJson(proUser(), "/api/pro/requests", WITH_PROFILE).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("already_pro"));

		for (int i = 0; i < 3; i++) {
			postJson(member, "/api/pro/requests", WITH_PROFILE).andExpect(status().isCreated());
			mvc.perform(delete("/api/pro/requests/current").with(signedInAs(member)).with(xsrf()))
				.andExpect(status().isNoContent());
		}
		postJson(member, "/api/pro/requests", WITH_PROFILE).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("rate_limited"));
	}

	@Test
	void givenPendingRequest_whenAdminApproves_thenProWithExpiry_userMailed_andAudited() throws Exception {
		AppUser member = existingUser();
		long id = Long.parseLong(read(postJson(member, "/api/pro/requests", "{\"goal\":\"g\",\"profileUrl\":\"https://github.com/nam\"}"), "$.id"));
		AppUser admin = admin();

		getAs(admin, "/api/admin/pro/requests?status=PENDING&q=" + member.email().substring(0, 6))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[0].id").value(id))
			.andExpect(jsonPath("$.items[0].user.email").value(member.email()));

		postJson(admin, "/api/admin/pro/requests/" + id + "/approve", "{\"expiresAt\":\"2099-12-31\",\"note\":\"ok\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("APPROVED"));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"))
			.andExpect(jsonPath("$.proExpiresAt").value("2099-12-31T17:00:00Z"));
		assertThat(lastMailTo(member.email()).subject()).contains("Pro");
		assertThat(auditRows("pro.request.approve", "pro_request:" + id)).isEqualTo(1);

		postJson(admin, "/api/admin/pro/requests/" + id + "/approve", "{}").andExpect(status().isConflict());
		getAs(admin, "/api/admin/pro/members?q=" + member.email()).andExpect(jsonPath("$.items[0].user.id").value(member.id()))
			.andExpect(jsonPath("$.items[0].source").value("MANUAL"));
	}

	@Test
	void givenPendingRequest_whenRejected_thenReasonMailed_andReasonRequired() throws Exception {
		AppUser member = existingUser();
		long id = Long.parseLong(read(postJson(member, "/api/pro/requests", WITH_PROFILE), "$.id"));
		AppUser admin = admin();
		postJson(admin, "/api/admin/pro/requests/" + id + "/reject", "{\"reason\":\"\"}").andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/requests/" + id + "/reject", "{\"reason\":\"Chưa đủ thông tin\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("REJECTED"));
		assertThat(lastMailTo(member.email()).text()).contains("Chưa đủ thông tin");
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.request.decisionNote").value("Chưa đủ thông tin"));
	}

	@Test
	void givenRankRules_thenMembersAndEditorsAre403_adminCannotActOnAdmins_andOwnerCan() throws Exception {
		for (SystemRole role : new SystemRole[] { SystemRole.MEMBER, SystemRole.EDITOR }) {
			AppUser user = existingUser(role);
			getAs(user, "/api/admin/pro/requests").andExpect(status().isForbidden());
			getAs(user, "/api/admin/pro/orders").andExpect(status().isForbidden());
			postJson(user, "/api/admin/pro/grants", "{\"email\":\"x@example.com\"}").andExpect(status().isForbidden());
		}
		AppUser otherAdmin = admin();
		jdbc.update("insert into pro_request (user_id) values (?)", otherAdmin.id());
		long id = jdbc.queryForObject("select id from pro_request where user_id = ?", Long.class, otherAdmin.id());
		postJson(admin(), "/api/admin/pro/requests/" + id + "/approve", "{}").andExpect(status().isForbidden());
		postJson(otherAdmin, "/api/admin/pro/requests/" + id + "/approve", "{}").andExpect(status().isForbidden());
		postJson(existingUser(SystemRole.OWNER), "/api/admin/pro/requests/" + id + "/approve", "{}").andExpect(status().isOk());
	}

	@Test
	void givenAdmin_whenGrantingByEmailThenRevoking_thenTierFollows_andMailsAndAudit() throws Exception {
		AppUser member = existingUser();
		AppUser admin = admin();
		postJson(admin, "/api/admin/pro/grants", "{\"email\":\"nobody-" + member.id() + "@example.com\"}")
			.andExpect(status().isNotFound());
		postJson(admin, "/api/admin/pro/grants", "{\"email\":\"" + member.email().toUpperCase() + "\",\"note\":\"gift\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.userId").value(member.id()));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(auditRows("pro.grant", "user:" + member.id())).isEqualTo(1);

		postJson(admin, "/api/admin/pro/users/" + member.id() + "/revoke", "{\"reason\":\"sharing\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.revoked").value(1));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"));
		assertThat(lastMailTo(member.email()).text()).contains("sharing");
		assertThat(auditRows("pro.revoke", "user:" + member.id())).isEqualTo(1);
		postJson(admin, "/api/admin/pro/users/" + admin.id() + "/revoke", "{}").andExpect(status().isForbidden());
	}

}
