package com.vinhnq.api.rbac.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Custom role CRUD, system-role immutability, catalogue, audit. */
class RoleAdministrationTest extends RbacSupport {

	@Autowired
	InviteService invites;

	@Autowired
	RoleService roles;

	@Test
	void givenPermissionEnum_whenComparingWithSeededTableAndCatalogue_thenIdentical() throws Exception {
		List<String> enumKeys = Arrays.stream(Permission.values()).map(Permission::key).sorted().toList();

		assertThat(jdbc.queryForList("select key from permission order by key", String.class)).isEqualTo(enumKeys);
		String body = mvc.perform(get("/api/admin/permissions").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(body, "$[*].key")).containsExactlyInAnyOrderElementsOf(enumKeys);
	}

	@Test
	void givenSeededSystemRoles_whenListing_thenRanksPermissionsAndMemberCounts() throws Exception {
		existingUser(SystemRole.EDITOR);

		mvc.perform(get("/api/admin/roles").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].key").value("OWNER"))
			.andExpect(jsonPath("$[0].rank").value(100))
			.andExpect(jsonPath("$[0].permissions.length()").value(Permission.values().length))
			.andExpect(jsonPath("$[?(@.key == 'ADMIN')].rank").value(80))
			.andExpect(jsonPath("$[?(@.key == 'EDITOR')].permissions[*]",
					containsInAnyOrder("contributions.review", "content.edit", "comments.moderate")))
			.andExpect(jsonPath("$[?(@.key == 'MEMBER')].permissions.length()").value(0))
			.andExpect(jsonPath("$[?(@.key == 'EDITOR')].system").value(true))
			.andExpect(jsonPath("$[?(@.key == 'EDITOR')].members").value(org.hamcrest.Matchers.everyItem(
					org.hamcrest.Matchers.greaterThanOrEqualTo(1))));
	}

	@Test
	void givenOwner_whenCreatingCustomRole_then201AndAuditedWithAfterState() throws Exception {
		String key = uniqueKey("reviewer").toLowerCase();

		String body = createRole(existingUser(SystemRole.OWNER), key, 40, List.of("contributions.review"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.key").value(key.toUpperCase()))
			.andExpect(jsonPath("$.system").value(false))
			.andExpect(jsonPath("$.members").value(0))
			.andReturn()
			.getResponse()
			.getContentAsString();

		long id = ((Number) JsonPath.read(body, "$.id")).longValue();
		String detail = jdbc.queryForObject(
				"select detail::text from audit_log where action = 'role.create' and target = ?", String.class,
				"role:" + id);
		assertThat(detail).contains("\"after\"").contains("contributions.review").contains("\"rank\": 40");
	}

	@Test
	void givenInvalidRoleInput_whenCreating_then400Or409() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		createRole(owner, "x", 10, List.of()).andExpect(status().isBadRequest());
		createRole(owner, uniqueKey("R"), 100, List.of()).andExpect(status().isBadRequest());
		createRole(owner, uniqueKey("R"), 10, List.of("nope.nothing")).andExpect(status().isBadRequest());
		createRole(owner, "EDITOR", 10, List.of()).andExpect(status().isConflict());
	}

	@Test
	void givenAdmin_whenCreatingRoleRankedAtOrAboveOwnRank_then403() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);

		createRole(admin, uniqueKey("R"), 80, List.of()).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value(containsString("rank must be below yours (80)")));
		createRole(admin, uniqueKey("R"), 79, List.of("users.read")).andExpect(status().isCreated());
	}

	@Test
	void givenRoleManagerWithoutAuditRead_whenCreatingRoleWithAuditRead_then403() throws Exception {
		AppUser manager = userWithRole(customRole(60, "roles.manage", "users.read"));

		createRole(manager, uniqueKey("R"), 30, List.of("audit.read")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot grant permissions you do not hold: [audit.read]"));
		createRole(manager, uniqueKey("R"), 30, List.of("users.read")).andExpect(status().isCreated());
	}

	@Test
	void givenCustomRole_whenOwnerChangesPermissions_thenAuditedBeforeAfterAndAppliedOnNextRequest()
			throws Exception {
		long roleId = customRole(40, "contributions.review");
		AppUser holder = userWithRole(roleId);
		mvc.perform(get("/api/admin/users").with(signedInAs(holder))).andExpect(status().isForbidden());

		patchRole(existingUser(SystemRole.OWNER), roleId,
				"{\"name\":\"Reviewer+\",\"permissions\":[\"contributions.review\",\"users.read\"]}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.name").value("Reviewer+"))
			.andExpect(jsonPath("$.permissions", containsInAnyOrder("contributions.review", "users.read")))
			.andExpect(jsonPath("$.members").value(1));

		mvc.perform(get("/api/admin/users").with(signedInAs(holder))).andExpect(status().isOk());
		String detail = jdbc.queryForObject(
				"select detail::text from audit_log where action = 'role.permissions' and target = ?", String.class,
				"role:" + roleId);
		assertThat(detail).contains("\"before\"").contains("\"after\"").contains("users.read");
	}

	@Test
	void givenAdmin_whenEditingCustomRoleUpToOwnRank_then403() throws Exception {
		long roleId = customRole(40);

		patchRole(existingUser(SystemRole.ADMIN), roleId, "{\"rank\":80}").andExpect(status().isForbidden());
		patchRole(existingUser(SystemRole.ADMIN), customRole(85), "{\"name\":\"x\"}")
			.andExpect(status().isForbidden());
	}

	@Test
	void givenSystemRoles_whenEdited_thenOwnerAndMemberFixedAdminAndEditorOwnerOnlyWithoutRankChange()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser admin = existingUser(SystemRole.ADMIN);

		patchRole(owner, roleId(SystemRole.OWNER), "{\"name\":\"Boss\"}").andExpect(status().isForbidden());
		patchRole(owner, roleId(SystemRole.MEMBER), "{\"permissions\":[\"users.read\"]}")
			.andExpect(status().isForbidden());
		patchRole(admin, roleId(SystemRole.EDITOR), "{\"name\":\"Editors\"}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("Only the owner can change the system role EDITOR"));
		patchRole(owner, roleId(SystemRole.ADMIN), "{\"rank\":90}").andExpect(status().isForbidden());

		patchRole(owner, roleId(SystemRole.EDITOR),
				"{\"permissions\":[\"contributions.review\",\"content.edit\",\"comments.moderate\",\"analytics.read\"]}")
			.andExpect(status().isOk());
		patchRole(owner, roleId(SystemRole.EDITOR), "{\"permissions\":[\"contributions.review\",\"content.edit\",\"comments.moderate\"]}")
			.andExpect(status().isOk());
	}

	@Test
	void givenRoles_whenDeleting_thenOnlyEmptyCustomRolesGoAndItIsAudited() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long used = customRole(30);
		userWithRole(used);
		long empty = customRole(30);

		mvc.perform(delete("/api/admin/roles/" + used).with(signedInAs(owner)).with(xsrf()))
			.andExpect(status().isConflict());
		mvc.perform(delete("/api/admin/roles/" + roleId(SystemRole.EDITOR)).with(signedInAs(owner)).with(xsrf()))
			.andExpect(status().isForbidden());
		mvc.perform(delete("/api/admin/roles/" + empty).with(signedInAs(owner)).with(xsrf()))
			.andExpect(status().isNoContent());

		assertThat(auditRows("role.delete", "role:" + empty)).isEqualTo(1);
		mvc.perform(get("/api/admin/roles").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.id == " + empty + ")]").isEmpty());
	}

	@Test
	void givenPendingInviteForRole_whenDeleting_then409() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long roleId = customRole(30);
		invites.create(owner, uniqueEmail(), roles.require(roleId), com.vinhnq.api.mail.domain.MailLocale.VI);

		mvc.perform(delete("/api/admin/roles/" + roleId).with(signedInAs(owner)).with(xsrf()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value(containsString("pending invites")));
	}

}
