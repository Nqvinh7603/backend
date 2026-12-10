package com.vinhnq.api.rbac.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Finer permissions, owner-only permissions, and the rules that keep someone able to manage access. */
class AccessGuardrailTest extends RbacSupport {

	@Autowired
	RoleService roles;

	@Autowired
	PlatformTransactionManager transactions;

	@Test
	void givenOwnerOnlyPermissions_whenGrantingThemToAnotherRole_then403EvenForTheOwner() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		createRole(owner, uniqueKey("SUPPORT"), 30, List.of("users.impersonate")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("Only the owner may hold [users.impersonate]"));
		patchRole(owner, roleId(SystemRole.ADMIN), "{\"permissions\":[\"users.read\",\"users.detail\"]}")
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/permissions").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.key == 'users.detail')].ownerOnly").value(true))
			.andExpect(jsonPath("$[?(@.key == 'orders.view')].area").value("ORDERS"));
	}

	@Test
	void givenAnAdmin_whenEditingTheirOwnRole_then403SoTheyCannotCutTheirWayBack() throws Exception {
		long managers = customRole(60, "roles.manage", "users.read");
		AppUser manager = userWithRole(managers);
		patchRole(manager, managers, "{\"permissions\":[\"users.read\"]}").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.detail").value("You cannot change your own role; ask someone ranked above you"));
	}

	@Test
	void givenNobodyActiveWouldManageRoles_whenAChangeCommits_thenItIsRefused() {
		TransactionTemplate tx = new TransactionTemplate(transactions);
		assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
			jdbc.update("update app_user set status = 'DISABLED'");
			roles.requireAccessManagerLeft();
		})).isInstanceOf(ConflictException.class);
		assertThat(jdbc.queryForObject("select count(*) from app_user where status = 'ACTIVE'", Long.class)).isPositive();
	}

	@Test
	void givenAnalyticsOnly_whenOpeningAdminScreens_thenActivityButNotPeople() throws Exception {
		AppUser analyst = userWithRole(customRole(30, "analytics.read"));
		mvc.perform(get("/api/admin/activity").with(signedInAs(analyst))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/funnel").with(signedInAs(analyst))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/people").with(signedInAs(analyst))).andExpect(status().isForbidden());
	}

	@Test
	void givenOrdersViewOnly_whenReadingAndActing_thenReadsWorkAndActionsAre403() throws Exception {
		AppUser viewer = userWithRole(customRole(30, "orders.view"));
		mvc.perform(get("/api/admin/pro/orders").with(signedInAs(viewer))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/pro/alerts").with(signedInAs(viewer))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/pro/plans").with(signedInAs(viewer))).andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/pro/alerts/1/ack").with(signedInAs(viewer)).with(xsrf()))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenAPermissionRemovedFromARole_whenItsHolderAsksNext_thenItIsGoneWithoutSigningInAgain() throws Exception {
		long role = customRole(30, "analytics.read", "users.read");
		AppUser holder = userWithRole(role);
		mvc.perform(get("/api/admin/activity").with(signedInAs(holder))).andExpect(status().isOk());

		patchRole(existingUser(SystemRole.OWNER), role, "{\"permissions\":[\"users.read\"]}").andExpect(status().isOk());

		mvc.perform(get("/api/admin/activity").with(signedInAs(holder))).andExpect(status().isForbidden());
		mvc.perform(get("/api/me").with(signedInAs(holder))).andExpect(jsonPath("$.permissions[0]").value("users.read"));
	}

	@Test
	void givenBuiltInRoles_thenModeratorAndContributorExistAndCannotBeDeleted() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		mvc.perform(get("/api/admin/roles").with(signedInAs(owner)))
			.andExpect(jsonPath("$[?(@.key == 'MODERATOR')].system").value(true))
			.andExpect(jsonPath("$[?(@.key == 'MODERATOR')].rank").value(40))
			.andExpect(jsonPath("$[?(@.key == 'CONTRIBUTOR')].permissions[0]").value("content.edit"));
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
			.delete("/api/admin/roles/" + roleId(SystemRole.MODERATOR))
			.with(signedInAs(owner))
			.with(xsrf())).andExpect(status().isForbidden());
	}

	@Test
	void givenRoleChanges_whenReadingTheAccessLog_thenOnlyAccessActionsCome() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		customRole(10, "users.read");
		mvc.perform(get("/api/admin/audit?prefix=role.&size=20").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[*].action", everyItem(startsWith("role."))));
		mvc.perform(get("/api/admin/audit?prefix=Role").with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

}
