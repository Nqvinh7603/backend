package com.vinhnq.api.acquisition.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/**
 * Given the web proxy's first-source cookie and landing counts, When a brand-new member makes their first signed-in
 * request, Then the source is stored once and the cookie is retired; old members are never counted as sign-ups, and
 * the admin report adds visitors, sign-ups and paying members per source.
 */
class AcquisitionTest extends IntegrationTestSupport {

	static final String TOKEN = "test-content-token";

	@BeforeEach
	void clean() {
		jdbc.update("delete from landing_daily");
		jdbc.update("delete from signup_source");
	}

	private void landing(String source) throws Exception {
		mvc.perform(post("/api/internal/landings").header("X-Content-Token", TOKEN)
			.contentType(MediaType.APPLICATION_JSON).content("{\"source\":\"" + source + "\"}"))
			.andExpect(status().isNoContent());
	}

	private Integer signupRows(long userId) {
		return jdbc.queryForObject("select count(*) from signup_source where user_id = ?", Integer.class, userId);
	}

	@Test
	void givenLandings_thenCountedPerSourceAndDay_andMalformedOrUnauthenticatedIgnored() throws Exception {
		landing("threads");
		landing("threads");
		landing("unikorn");
		landing("Bad Source<script>");
		assertThat(jdbc.queryForObject("select sum(visitors) from landing_daily where source = 'threads'", Integer.class)).isEqualTo(2);
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isEqualTo(2);
		mvc.perform(post("/api/internal/landings").contentType(MediaType.APPLICATION_JSON).content("{\"source\":\"x\"}"))
			.andExpect(status().is4xxClientError());
		assertThat(jdbc.queryForObject("select count(*) from landing_daily", Integer.class)).isEqualTo(2);
	}

	@Test
	void givenNewMemberWithCookie_whenFirstSignedInRequest_thenSourceStoredOnce_andCookieRetired() throws Exception {
		AppUser user = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(user)).cookie(new Cookie("sr_src", "threads")))
			.andExpect(status().isOk())
			.andExpect(header().stringValues("Set-Cookie", org.hamcrest.Matchers.hasItem(org.hamcrest.Matchers.startsWith("sr_src=-"))));
		assertThat(jdbc.queryForObject("select source from signup_source where user_id = ?", String.class, user.id())).isEqualTo("threads");

		mvc.perform(get("/api/me").with(signedInAs(user)).cookie(new Cookie("sr_src", "google")));
		assertThat(jdbc.queryForObject("select source from signup_source where user_id = ?", String.class, user.id())).isEqualTo("threads");

		String retired = mvc.perform(get("/api/me").with(signedInAs(user)).cookie(new Cookie("sr_src", "-")))
			.andReturn().getResponse().getHeaders("Set-Cookie").toString();
		assertThat(retired).doesNotContain("sr_src");
	}

	@Test
	void givenOldMember_orGuest_orBadCookie_thenNoSignupStored() throws Exception {
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '3 days' where id = ?", old.id());
		mvc.perform(get("/api/me").with(signedInAs(old)).cookie(new Cookie("sr_src", "fb"))).andExpect(status().isOk());
		assertThat(signupRows(old.id())).isZero();

		AppUser fresh = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(fresh)).cookie(new Cookie("sr_src", "DROP TABLE"))).andExpect(status().isOk());
		assertThat(signupRows(fresh.id())).isZero();

		mvc.perform(get("/api/leaderboard").cookie(new Cookie("sr_src", "threads"))).andExpect(header().doesNotExist("Set-Cookie"));
	}

	@Test
	void givenVisitsSignupsAndAPayment_whenAdminReads_thenPerSourceTotals_andMembersAreForbidden() throws Exception {
		landing("threads");
		landing("threads");
		landing("google");
		AppUser a = existingUser();
		AppUser b = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(a)).cookie(new Cookie("sr_src", "threads")));
		mvc.perform(get("/api/me").with(signedInAs(b)).cookie(new Cookie("sr_src", "threads")));
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'PAYMENT', 'test')", b.id());

		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/acquisition").param("days", "7").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.days").value(7))
			.andExpect(jsonPath("$.rows[0].source").value("threads"))
			.andExpect(jsonPath("$.rows[0].visitors").value(2))
			.andExpect(jsonPath("$.rows[0].signups").value(2))
			.andExpect(jsonPath("$.rows[0].paid").value(1))
			.andExpect(jsonPath("$.rows[1].source").value("google"))
			.andExpect(jsonPath("$.rows[1].signups").value(0));
		mvc.perform(get("/api/admin/acquisition").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/acquisition").param("days", "12345").with(signedInAs(admin)))
			.andExpect(jsonPath("$.days").value(30));
	}

}
