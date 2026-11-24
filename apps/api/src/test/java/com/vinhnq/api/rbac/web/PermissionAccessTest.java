package com.vinhnq.api.rbac.web;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Endpoints are guarded by permissions, and assignment follows the anti-escalation rules. */
class PermissionAccessTest extends RbacSupport {

	@Test
	void givenCustomRoleWithOnlyContributionsReview_whenUsingAdminApi_thenCanReviewButNotListUsers()
			throws Exception {
		AppUser reviewer = userWithRole(customRole(30, "contributions.review"));
		String contribution = submitContribution(existingUser());

		mvc.perform(get("/api/admin/contributions").with(signedInAs(reviewer))).andExpect(status().isOk());
		mvc.perform(patch("/api/admin/contributions/" + contribution).with(signedInAs(reviewer))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"ACCEPTED\"}")).andExpect(status().isOk());

		for (String path : new String[] { "/api/admin/users", "/api/admin/invites", "/api/admin/settings",
				"/api/admin/audit", "/api/admin/roles" }) {
			mvc.perform(get(path).with(signedInAs(reviewer))).andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/me").with(signedInAs(reviewer)))
			.andExpect(jsonPath("$.permissions[0]").value("contributions.review"))
			.andExpect(jsonPath("$.permissions.length()").value(1));
	}

	@Test
	void givenUsersReadOnly_whenChangingSomeone_then403ButListingWorks() throws Exception {
		AppUser viewer = userWithRole(customRole(60, "users.read"));

		mvc.perform(get("/api/admin/users").with(signedInAs(viewer))).andExpect(status().isOk());
		patchUser(viewer, existingUser().id(), "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden());
	}

	@Test
	void givenRoleAssignerWithoutUsersManage_whenDisablingSomeone_then403MissingPermission() throws Exception {
		AppUser assigner = userWithRole(customRole(60, "roles.assign"));

		patchUser(assigner, existingUser().id(), "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("Missing permission users.manage"));
		patchUser(assigner, existingUser().id(), "{\"role\":\"MEMBER\"}").andExpect(status().isOk());
	}

	@Test
	void givenAssignerLackingRolePermissions_whenAssigningThatRole_then403() throws Exception {
		AppUser assigner = userWithRole(customRole(60, "roles.assign"));

		patchUser(assigner, existingUser().id(), "{\"role\":\"EDITOR\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value(containsString("do not hold")));
	}

	@Test
	void givenAdmin_whenAssigningAdmin_then403OnlyOwnerMakesAdmins() throws Exception {
		AppUser member = existingUser();

		patchUser(existingUser(SystemRole.ADMIN), member.id(), "{\"role\":\"ADMIN\"}").andExpect(status().isForbidden());
		patchUser(existingUser(SystemRole.OWNER), member.id(), "{\"roleId\":" + roleId(SystemRole.ADMIN) + "}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.role").value("ADMIN"))
			.andExpect(jsonPath("$.roleName").value("Admin"));
	}

	@Test
	void givenAdmin_whenAssigningCustomRoleBelowOwnRank_thenAssignedAndAudited() throws Exception {
		long roleId = customRole(60, "users.read");
		AppUser member = existingUser();

		patchUser(existingUser(SystemRole.ADMIN), member.id(), "{\"roleId\":" + roleId + "}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.roleId").value(roleId));
		org.assertj.core.api.Assertions.assertThat(auditRows("user.role", "user:" + member.id())).isEqualTo(1);
	}

	@Test
	void givenAnyone_whenGrantingOwnerOrChangingAnOwnerOrSelf_then403() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);

		patchUser(owner, existingUser().id(), "{\"role\":\"OWNER\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("OWNER is only granted through OWNER_EMAILS"));
		patchUser(admin, owner.id(), "{\"status\":\"DISABLED\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("An OWNER account cannot be changed"));
		patchUser(owner, owner.id(), "{\"role\":\"MEMBER\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot change your own account"));
		org.assertj.core.api.Assertions
			.assertThat(jdbc.queryForObject("select count(*) from app_user u join role r on r.id = u.role_id "
					+ "where r.key = 'OWNER' and u.status = 'ACTIVE' and u.id = ?", Integer.class, owner.id()))
			.isEqualTo(1);
	}

	@Test
	void givenRanks_whenAdminChangesUserWithEqualOrHigherRank_then403() throws Exception {
		AppUser highCustom = userWithRole(customRole(85));

		patchUser(existingUser(SystemRole.ADMIN), highCustom.id(), "{\"role\":\"MEMBER\"}")
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You can only manage users whose role ranks below yours"));
	}

	@Test
	void givenInviteWithRoleId_whenCreated_thenSameRankRules() throws Exception {
		long custom = customRole(40, "contributions.review");

		invite(existingUser(SystemRole.ADMIN), "{\"roleId\":" + custom + "}").andExpect(status().isCreated())
			.andExpect(jsonPath("$.role").value(org.hamcrest.Matchers.startsWith("R_")));
		invite(existingUser(SystemRole.ADMIN), "{\"roleId\":" + roleId(SystemRole.ADMIN) + "}")
			.andExpect(status().isForbidden());
		invite(existingUser(SystemRole.OWNER), "{\"role\":\"admin\"}").andExpect(status().isCreated());
		invite(existingUser(SystemRole.OWNER), "{}").andExpect(status().isBadRequest());
	}

	private org.springframework.test.web.servlet.ResultActions invite(AppUser actor, String roleJson)
			throws Exception {
		String json = roleJson.replaceFirst("\\{", "{\"email\":\"" + uniqueEmail() + "\"" + (roleJson.equals("{}") ? "" : ","));
		return mvc.perform(post("/api/admin/invites").with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private String submitContribution(AppUser author) throws Exception {
		String body = mvc.perform(post("/api/contributions").with(signedInAs(author))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"type\":\"QUESTION\",\"postSlug\":\"rbac-" + UUID.randomUUID()
					+ "\",\"locale\":\"en\",\"title\":\"T\",\"body\":\"B\"}"))
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(body, "$.id");
	}

}
