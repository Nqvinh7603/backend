package com.vinhnq.api.settings.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class SiteOwnerTest extends IntegrationTestSupport {

	private static final String COMPLETE = """
			{"name":" Mẫu ","address":"Cần Thơ","taxCode":"000000000000","phone":""}""";

	private static final String EMPTY = """
			{"name":"","address":"","taxCode":"","phone":""}""";

	@AfterEach
	void takeDown() {
		jdbc.update("delete from app_setting where key like 'site_owner_%'");
	}

	@Test
	void givenNothingFilledIn_whenGuestReads_then204() throws Exception {
		mvc.perform(get("/api/site-owner")).andExpect(status().isNoContent());
	}

	@Test
	void givenAdminFillsItIn_thenGuestsReadItAndTheAuditHoldsNoDetails_andEmptyTakesItDown() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);

		save(admin, COMPLETE).andExpect(status().isOk());
		mvc.perform(get("/api/site-owner"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(4))
			.andExpect(jsonPath("$.name").value("Mẫu"))
			.andExpect(jsonPath("$.taxCode").value("000000000000"));
		assertThat(jdbc.queryForObject("select detail::text from audit_log where actor_id = ? order by id desc limit 1",
				String.class, admin.id()))
			.doesNotContain("000000000000", "Mẫu");

		save(admin, EMPTY).andExpect(status().isOk());
		mvc.perform(get("/api/site-owner")).andExpect(status().isNoContent());
	}

	@Test
	void givenHalfFilledOrBadTaxCode_whenSaving_then400() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		save(admin, COMPLETE.replace("Cần Thơ", " ")).andExpect(status().isBadRequest());
		save(admin, COMPLETE.replace("000000000000", "abc")).andExpect(status().isBadRequest());
	}

	@Test
	void givenMember_whenSavingOrReadingTheForm_then403() throws Exception {
		AppUser member = existingUser(SystemRole.MEMBER);
		save(member, COMPLETE).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/settings/site-owner").with(signedInAs(member))).andExpect(status().isForbidden());
	}

	private ResultActions save(AppUser user, String body) throws Exception {
		return mvc.perform(put("/api/admin/settings/site-owner").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

}
