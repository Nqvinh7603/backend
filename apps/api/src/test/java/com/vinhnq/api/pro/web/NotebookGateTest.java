package com.vinhnq.api.pro.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;

/** Before launch ({@code app.notebook.public} off, the default): notebooks exist for the owner only. */
class NotebookGateTest extends ProSupport {

	@Test
	void givenNotLaunched_whenGuestOrMemberAsksForTheCatalog_then404() throws Exception {
		mvc.perform(get("/api/notebooks/catalog")).andExpect(status().isNotFound());
		getAs(existingUser(), "/api/notebooks/catalog").andExpect(status().isNotFound());
		getAs(admin(), "/api/notebooks/catalog").andExpect(status().isNotFound());
	}

	@Test
	void givenNotLaunched_whenMemberOrders_thenNoSuchNotebookOrPlan() throws Exception {
		AppUser member = existingUser();
		postJson(member, "/api/notebooks/java-core/orders", "{}").andExpect(status().isNotFound());
		postJson(member, "/api/pro/orders", "{\"plan\":\"NB_JAVA_CORE\"}").andExpect(status().isBadRequest());
	}

	@Test
	void givenNotLaunched_memberOwnsNothing_andHasNoComboPrice() throws Exception {
		getAs(existingUser(), "/api/notebooks/entitlements").andExpect(status().isOk())
			.andExpect(jsonPath("$.notebooks.length()").value(0))
			.andExpect(jsonPath("$.comboPriceVnd").doesNotExist());
	}

	@Test
	void givenOwner_thenSeesTheCatalog_ownsEverything_andMayOrder() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		getAs(owner, "/api/notebooks/catalog").andExpect(status().isOk())
			.andExpect(jsonPath("$.notebooks.length()").value(6));
		getAs(owner, "/api/notebooks/entitlements").andExpect(jsonPath("$.all").value(true))
			.andExpect(jsonPath("$.notebooks", Matchers.hasItems("java-core", "docker-devops")));
		postJson(owner, "/api/notebooks/all/orders", "{}").andExpect(status().isCreated())
			.andExpect(jsonPath("$.plan").value("NB_ALL"));
	}

	@Test
	void unknownNotebook_404() throws Exception {
		postJson(existingUser(SystemRole.OWNER), "/api/notebooks/kotlin/orders", "{}")
			.andExpect(status().isNotFound());
	}

}
