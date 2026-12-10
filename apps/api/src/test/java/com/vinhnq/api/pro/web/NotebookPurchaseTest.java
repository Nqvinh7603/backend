package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Sổ tay sold one by one (launched: {@code app.notebook.public=true}). Paid like any order, over the SePay bank feed;
 * a paid order grants notebooks for good and never touches Pro / Max time.
 */
@TestPropertySource(properties = "app.notebook.public=true")
class NotebookPurchaseTest extends ProSupport {

	@BeforeEach
	void noPromo() {
		jdbc.update("update pro_promo set active = false");
	}

	@org.junit.jupiter.api.AfterEach
	void promoBack() {
		jdbc.update("update pro_promo set active = true");
	}

	private ResultActions order(AppUser user, String notebook) throws Exception {
		return postJson(user, "/api/notebooks/" + notebook + "/orders", "{}");
	}

	private ResultActions sepay(String code, int amount) throws Exception {
		String body = "{\"id\":" + Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L)
				+ ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private void buy(AppUser user, String notebook) throws Exception {
		ResultActions created = order(user, notebook).andExpect(status().isCreated());
		sepay(read(created, "$.code"), Integer.parseInt(read(created, "$.amountVnd")))
			.andExpect(jsonPath("$.result").value("CONFIRMED"));
	}

	private List<String> owned(AppUser user) {
		return jdbc.queryForList("select notebook from notebook_entitlement where user_id = ? order by notebook",
				String.class, user.id());
	}

	@Test
	void givenMember_whenOrdersNotebookAndPaysOverSepay_thenOwnsItForGood() throws Exception {
		AppUser member = existingUser();

		ResultActions created = order(member, "java-core").andExpect(status().isCreated())
			.andExpect(jsonPath("$.plan").value("NB_JAVA_CORE"))
			.andExpect(jsonPath("$.amountVnd").value(49000))
			.andExpect(jsonPath("$.tier").value("NOTEBOOK"))
			.andExpect(jsonPath("$.notebook").value("java-core"))
			.andExpect(jsonPath("$.qrPayload").isNotEmpty());
		sepay(read(created, "$.code"), 49000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(owned(member)).containsExactly("java-core");
		getAs(member, "/api/notebooks/entitlements").andExpect(jsonPath("$.notebooks", Matchers.contains("java-core")))
			.andExpect(jsonPath("$.all").value(false))
			.andExpect(jsonPath("$.comboPriceVnd").value(199000 - 49000));
		// No Pro was given: still a free member, no entitlement row.
		getAs(member, "/api/pro/status").andExpect(jsonPath("$.tier").value("MEMBER"));
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ?", Integer.class,
				member.id())).isZero();
		// The order is in the admin list as a notebook order.
		AppUser admin = admin();
		getAs(admin, "/api/admin/notebooks/grants?userId=" + member.id())
			.andExpect(jsonPath("$[0].notebook").value("java-core"))
			.andExpect(jsonPath("$[0].source").value("PAYMENT"))
			.andExpect(jsonPath("$[0].orderCode").value(read(created, "$.code")));
	}

	@Test
	void givenMember_whenBuysTheCombo_thenOwnsAllSix() throws Exception {
		AppUser member = existingUser();

		buy(member, "all");

		assertThat(owned(member)).containsExactlyInAnyOrderElementsOf(Notebook.ids()).hasSize(6);
		getAs(member, "/api/notebooks/entitlements").andExpect(jsonPath("$.all").value(true))
			.andExpect(jsonPath("$.comboPriceVnd").doesNotExist());
	}

	@Test
	void givenOwnedNotebook_whenOrdersItAgain_then409_andTheComboIsDeducted() throws Exception {
		AppUser member = existingUser();
		buy(member, "system-design");

		order(member, "system-design").andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("notebook_owned"));
		// The same through the Pro checkout endpoint.
		postJson(member, "/api/pro/orders", "{\"plan\":\"NB_SYSTEM_DESIGN\"}").andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("notebook_owned"));
		// Combo: list price minus what they own (79 000).
		order(member, "all").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(120000));
	}

	@Test
	void givenAllOwned_whenOrdersTheCombo_then409() throws Exception {
		AppUser member = existingUser();
		buy(member, "all");

		order(member, "all").andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("notebook_owned"));
	}

	@Test
	void givenProMember_whenBuysNotebook_thenProEndUnchanged() throws Exception {
		AppUser member = existingUser();
		Instant end = Instant.now().plus(Duration.ofDays(40));
		grant(member, end);
		Instant before = entitlements.status(member.id()).expiresAt();

		buy(member, "spring");

		assertThat(entitlements.status(member.id()).expiresAt()).isEqualTo(before);
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ?", Integer.class,
				member.id())).isEqualTo(1);
		assertThat(owned(member)).containsExactly("spring");
	}

	@Test
	void givenLifetimeProMember_whenBuysNotebook_thenAllowed() throws Exception {
		AppUser member = existingUser();
		grant(member, null);

		buy(member, "database");

		assertThat(owned(member)).containsExactly("database");
	}

	@Test
	void givenLaunched_thenGuestsSeeTheCatalog_butNotInProPlans() throws Exception {
		mvc.perform(get("/api/notebooks/catalog?locale=vi")).andExpect(status().isOk())
			.andExpect(jsonPath("$.notebooks.length()").value(6))
			.andExpect(jsonPath("$.notebooks[0].id").value("java-core"))
			.andExpect(jsonPath("$.notebooks[0].plan").value("NB_JAVA_CORE"))
			.andExpect(jsonPath("$.notebooks[0].priceVnd").value(49000))
			.andExpect(jsonPath("$.combo.id").value("all"))
			.andExpect(jsonPath("$.combo.priceVnd").value(199000));
		mvc.perform(get("/api/pro/plans")).andExpect(status().isOk())
			.andExpect(jsonPath("$.plans[*].code", Matchers.everyItem(Matchers.not(Matchers.startsWith("NB_")))));
	}

	@Test
	void givenAdmin_whenGrantsTheCombo_thenMemberOwnsAll_andAudited() throws Exception {
		AppUser member = existingUser();
		buy(member, "docker-devops");

		postJson(admin(), "/api/admin/notebooks/grants",
				"{\"email\":" + json(member.email()) + ",\"notebook\":\"all\",\"note\":\"tặng\"}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.granted.length()").value(5));

		assertThat(owned(member)).hasSize(6);
		assertThat(auditRows("notebook.grant", "user:" + member.id())).isEqualTo(1);
	}

}
