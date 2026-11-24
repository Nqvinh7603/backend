package com.vinhnq.api.settings.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class SettingsAndAuditTest extends IntegrationTestSupport {

	@Test
	void givenDefaults_whenGetSettings_thenOpen() throws Exception {
		mvc.perform(get("/api/admin/settings").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.signupMode").value("OPEN"));
	}

	@Test
	void givenAdmin_whenSwitchingToInviteOnly_thenStoredAndAuditedAsNewestEntry() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);

		mvc.perform(put("/api/admin/settings").with(signedInAs(admin))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"signupMode\":\"INVITE_ONLY\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.signupMode").value("INVITE_ONLY"));

		mvc.perform(get("/api/admin/settings").with(signedInAs(admin)))
			.andExpect(jsonPath("$.signupMode").value("INVITE_ONLY"));
		mvc.perform(get("/api/admin/audit").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[0].action").value("settings.change"))
			.andExpect(jsonPath("$.items[0].actorId").value(admin.id()))
			.andExpect(jsonPath("$.items[0].actorEmail").value(admin.email()))
			.andExpect(jsonPath("$.items[0].target").value("setting:signup_mode"))
			.andExpect(jsonPath("$.items[0].detail.from").value("OPEN"))
			.andExpect(jsonPath("$.items[0].detail.to").value("INVITE_ONLY"))
			.andExpect(jsonPath("$.items.length()").value(org.hamcrest.Matchers.lessThanOrEqualTo(50)));
	}

	@Test
	void givenSystemActionWithoutActor_whenListingAudit_thenActorEmailIsNull() throws Exception {
		jdbc.update("insert into audit_log (actor_id, action, target, detail, at) "
				+ "values (null, 'system.test', 'system', '{}'::jsonb, now() + interval '1 hour')");

		mvc.perform(get("/api/admin/audit").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(jsonPath("$.items[0].action").value("system.test"))
			.andExpect(jsonPath("$.items[0].actorId").isEmpty())
			.andExpect(jsonPath("$.items[0].actorEmail").isEmpty());
		jdbc.update("delete from audit_log where action = 'system.test'");
	}

	@Test
	void givenUnknownMode_whenPut_then400() throws Exception {
		mvc.perform(put("/api/admin/settings").with(signedInAs(existingUser(SystemRole.OWNER)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"signupMode\":\"CLOSED\"}")).andExpect(status().isBadRequest());
	}

}
