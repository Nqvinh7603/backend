package com.vinhnq.api.user.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class AdminAccessTest extends IntegrationTestSupport {

	@ParameterizedTest
	@ValueSource(strings = { "/api/admin/users", "/api/admin/invites", "/api/admin/settings", "/api/admin/audit",
			"/api/admin/contributions" })
	void givenAnonymous_whenAnyAdminEndpoint_then401(String path) throws Exception {
		mvc.perform(get(path)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error").value("unauthenticated"));
	}

	@ParameterizedTest
	@ValueSource(strings = { "/api/admin/users", "/api/admin/invites", "/api/admin/settings", "/api/admin/audit",
			"/api/admin/contributions" })
	void givenMember_whenAnyAdminEndpoint_then403(String path) throws Exception {
		mvc.perform(get(path).with(signedInAs(existingUser())))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("forbidden"));
	}

	@ParameterizedTest
	@ValueSource(strings = { "/api/admin/users", "/api/admin/invites", "/api/admin/settings", "/api/admin/audit" })
	void givenEditor_whenAdminOnlyEndpoint_then403(String path) throws Exception {
		mvc.perform(get(path).with(signedInAs(existingUser(Role.EDITOR)))).andExpect(status().isForbidden());
	}

	@Test
	void givenEditor_whenContributionQueue_then200() throws Exception {
		mvc.perform(get("/api/admin/contributions").with(signedInAs(existingUser(Role.EDITOR))))
			.andExpect(status().isOk());
	}

	@ParameterizedTest
	@ValueSource(strings = { "ADMIN", "OWNER" })
	void givenAdminOrOwner_whenAdminEndpoints_then200(Role role) throws Exception {
		AppUser admin = existingUser(role);
		for (String path : new String[] { "/api/admin/users", "/api/admin/invites", "/api/admin/settings",
				"/api/admin/audit", "/api/admin/contributions" }) {
			mvc.perform(get(path).with(signedInAs(admin))).andExpect(status().isOk());
		}
	}

	@Test
	void givenSignedIn_whenMe_thenIncludesRoleAndStatus() throws Exception {
		mvc.perform(get("/api/me").with(signedInAs(existingUser(Role.EDITOR))))
			.andExpect(jsonPath("$.role").value("EDITOR"))
			.andExpect(jsonPath("$.status").value("ACTIVE"))
			.andExpect(jsonPath("$.hasGoogle").value(true))
			.andExpect(jsonPath("$.hasPassword").value(false));
	}

}
