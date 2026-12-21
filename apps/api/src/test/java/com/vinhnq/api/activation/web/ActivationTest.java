package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Onboarding checklist from real progress, funnel events (deduplicated, staff excluded) and the admin report. */
class ActivationTest extends IntegrationTestSupport {

	static final String TOKEN = "test-content-token";

	@Autowired
	FunnelService funnel;

	private ResultActions postAs(AppUser user, String url, String json) throws Exception {
		return mvc.perform(post(url).with(signedInAs(user)).with(xsrf()).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	private int events(AppUser user, String event) {
		return jdbc.queryForObject("select count(*) from funnel_event where user_id = ? and event = ?", Integer.class,
				user.id(), event);
	}

	@Test
	void givenNewMember_whenStepsHappen_thenChecklistFollowsRealProgress_andCompletesOnce() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/onboarding").with(signedInAs(member))).andExpect(status().isOk())
			.andExpect(jsonPath("$.visible").value(true))
			.andExpect(jsonPath("$.done").value(0))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.steps.answer").value(false));
		// (a) a learned card synced to the server, (b) a graded run of the examples.
		jdbc.update("insert into user_progress (user_id, data, version) values (?, '{\"cards\":{\"jvm/gc\":{\"box\":1}}}'::jsonb, 1)",
				member.id());
		jdbc.update("insert into code_progress (user_id, exercise, runs) values (?, 'x', 1)", member.id());
		mvc.perform(get("/api/onboarding").with(signedInAs(member)))
			.andExpect(jsonPath("$.steps.answer").value(true))
			.andExpect(jsonPath("$.steps.code").value(true))
			.andExpect(jsonPath("$.steps.simulation").value(false))
			.andExpect(jsonPath("$.completed").value(false));
		postAs(member, "/api/onboarding/simulation", "{\"flow\":\"cache-aside\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.done").value(3))
			.andExpect(jsonPath("$.completed").value(true))
			.andExpect(jsonPath("$.visible").value(true));
		postAs(member, "/api/onboarding/simulation", "{}").andExpect(status().isOk());
		assertThat(jdbc.queryForList("select detail from funnel_event where user_id = ? and event = 'onboarding_step' order by detail",
				String.class, member.id())).containsExactly("answer", "code", "simulation");
		mvc.perform(post("/api/onboarding/dismiss").with(signedInAs(member)).with(xsrf())).andExpect(status().isNoContent());
		mvc.perform(get("/api/onboarding").with(signedInAs(member))).andExpect(jsonPath("$.visible").value(false))
			.andExpect(jsonPath("$.completed").value(true));
	}

	@Test
	void givenMemberOlderThanAWeek_thenNoChecklist_andGuestsGetNothing() throws Exception {
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '8 days' where id = ?", old.id());
		mvc.perform(get("/api/onboarding").with(signedInAs(old))).andExpect(jsonPath("$.visible").value(false));
		postAs(old, "/api/onboarding/simulation", "{}").andExpect(status().isOk()).andExpect(jsonPath("$.steps.simulation").value(false));
		assertThat(events(old, "onboarding_step")).isZero();
		mvc.perform(get("/api/onboarding")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenSignup_thenRecordedOnce_andBrowserEventsAreDeduplicatedPerDay() throws Exception {
		AppUser member = existingUser();
		awaitEvents();
		assertThat(events(member, "signup")).isEqualTo(1);
		postAs(member, "/api/funnel/events", "{\"event\":\"upsell_shown\",\"detail\":\"question\"}").andExpect(status().isNoContent());
		postAs(member, "/api/funnel/events", "{\"event\":\"upsell_shown\",\"detail\":\"question\"}").andExpect(status().isNoContent());
		postAs(member, "/api/funnel/events", "{\"event\":\"upsell_shown\",\"detail\":\"runner\"}").andExpect(status().isNoContent());
		postAs(member, "/api/funnel/events", "{\"event\":\"checkout_opened\",\"detail\":\"PRO_3M\"}").andExpect(status().isNoContent());
		assertThat(events(member, "upsell_shown")).isEqualTo(2);
		// Unknown detail formats are dropped to '', not stored raw.
		assertThat(jdbc.queryForObject("select detail from funnel_event where user_id = ? and event = 'checkout_opened'",
				String.class, member.id())).isEmpty();
		postAs(member, "/api/funnel/events", "{\"event\":\"order_confirmed\"}").andExpect(status().isBadRequest());
		mvc.perform(post("/api/funnel/events").with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"upsell_shown\"}")).andExpect(status().isUnauthorized());
	}

	/**
	 * Given a member on the checkout,
	 * when the browser reports each step (plan picked, QR shown, a field copied, page left, cheaper plan shown and picked),
	 * then each is stored once per member, detail and day, with the lower-case detail kept.
	 */
	@Test
	void givenCheckoutSteps_whenReportedByTheBrowser_thenStoredOncePerDetailAndDay() throws Exception {
		AppUser member = existingUser();
		for (String event : java.util.List.of("checkout_plan_selected", "checkout_qr_shown", "checkout_copied", "checkout_left",
				"checkout_fallback_shown", "checkout_fallback_clicked", "checkout_max_steer_shown", "checkout_max_steer_clicked")) {
			String detail = event.equals("checkout_copied") ? "memo" : event.equals("checkout_left") ? "qr"
					: event.startsWith("checkout_max_steer") ? "primary" : "pro_3m";
			for (int i = 0; i < 2; i++) {
				postAs(member, "/api/funnel/events", "{\"event\":\"" + event + "\",\"detail\":\"" + detail + "\"}")
					.andExpect(status().isNoContent());
			}
			assertThat(events(member, event)).isEqualTo(1);
		}
		postAs(member, "/api/funnel/events", "{\"event\":\"checkout_copied\",\"detail\":\"amount\"}").andExpect(status().isNoContent());
		assertThat(events(member, "checkout_copied")).isEqualTo(2);
		assertThat(jdbc.queryForObject("select detail from funnel_event where user_id = ? and event = 'checkout_qr_shown'",
				String.class, member.id())).isEqualTo("pro_3m");
	}

	/**
	 * Given a new member in the first guided session after sign-up,
	 * when the browser reports it started and was completed (detail = level),
	 * then each is stored once per day; and a guest cannot report it.
	 */
	@Test
	void givenFirstSession_whenStartedAndCompleted_thenEachStoredOncePerDay() throws Exception {
		AppUser member = existingUser();
		for (String event : java.util.List.of("activation_started", "activation_completed")) {
			for (int i = 0; i < 2; i++) {
				postAs(member, "/api/funnel/events", "{\"event\":\"" + event + "\",\"detail\":\"junior\"}")
					.andExpect(status().isNoContent());
			}
			assertThat(events(member, event)).isEqualTo(1);
		}
		assertThat(jdbc.queryForObject("select detail from funnel_event where user_id = ? and event = 'activation_completed'",
				String.class, member.id())).isEqualTo("junior");
		mvc.perform(post("/api/funnel/events").with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"activation_started\"}")).andExpect(status().isUnauthorized());
	}

	/**
	 * Given a member clicking the Discord invite (footer, home card, /pro),
	 * when the browser reports community_clicked,
	 * then it is stored once per surface and day; a guest cannot report it and an API-only event is still refused.
	 */
	@Test
	void givenCommunityClick_whenReportedByTheBrowser_thenStoredOncePerSurfaceAndDay() throws Exception {
		AppUser member = existingUser();
		for (String surface : java.util.List.of("footer", "home", "pro")) {
			for (int i = 0; i < 2; i++) {
				postAs(member, "/api/funnel/events", "{\"event\":\"community_clicked\",\"detail\":\"" + surface + "\"}")
					.andExpect(status().isNoContent());
			}
		}
		assertThat(events(member, "community_clicked")).isEqualTo(3);
		assertThat(jdbc.queryForList("select detail from funnel_event where user_id = ? and event = 'community_clicked' order by detail",
				String.class, member.id())).containsExactly("footer", "home", "pro");
		postAs(member, "/api/funnel/events", "{\"event\":\"gift_redeemed\"}").andExpect(status().isBadRequest());
		mvc.perform(post("/api/funnel/events").with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"event\":\"community_clicked\",\"detail\":\"home\"}")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenStaff_thenNeverCounted() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser owner = existingUser(SystemRole.OWNER);
		postAs(admin, "/api/funnel/events", "{\"event\":\"upsell_shown\",\"detail\":\"question\"}").andExpect(status().isNoContent());
		postAs(owner, "/api/funnel/events", "{\"event\":\"checkout_opened\"}").andExpect(status().isNoContent());
		assertThat(events(admin, "upsell_shown")).isZero();
		assertThat(events(owner, "checkout_opened")).isZero();
	}

	@Test
	void givenGuestUpsellFromTheProxy_thenStoredAsAHashOncePerDay() throws Exception {
		String guest = "198.51.100.7 Mozilla/5.0 " + System.nanoTime();
		String body = "{\"event\":\"upsell_shown\",\"detail\":\"question_guest\",\"guest\":\"" + guest + "\"}";
		for (int i = 0; i < 2; i++) {
			mvc.perform(post("/api/internal/funnel").header("X-Content-Token", TOKEN).contentType(MediaType.APPLICATION_JSON)
				.content(body)).andExpect(status().isNoContent());
		}
		mvc.perform(post("/api/internal/funnel").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isUnauthorized());
		List<String> subjects = jdbc.queryForList(
				"select subject from funnel_event where detail = 'question_guest' and created_at > now() - interval '1 minute'",
				String.class);
		assertThat(subjects).isNotEmpty().allMatch(s -> s.startsWith("a:") && !s.contains("198.51"));
		assertThat(subjects).doesNotHaveDuplicates();
	}

	@Test
	void givenOrders_thenCreatedAndClaimedAreRecorded() throws Exception {
		AppUser member = existingUser();
		String code = JsonPath.read(postAs(member, "/api/pro/orders", "{\"plan\":\"PRO_3M\"}").andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString(), "$.code");
		postAs(member, "/api/pro/orders/" + code + "/claim", "{}").andExpect(status().isOk());
		awaitEvents();
		assertThat(events(member, "order_created")).isEqualTo(1);
		assertThat(events(member, "order_claimed")).isEqualTo(1);
	}

	@Test
	void givenEventsAcrossDays_thenDailyRollupAndAdminReport_onlyForAdmins() throws Exception {
		AppUser member = existingUser();
		Instant yesterdayVn = Instant.now().minusSeconds(26 * 3600);
		assertThat(funnel.record(member.id(), FunnelEvent.ORDER_CONFIRMED, "", yesterdayVn)).isTrue();
		assertThat(funnel.record(member.id(), FunnelEvent.ORDER_CONFIRMED, "", yesterdayVn)).isFalse();
		assertThat(funnel.record(member.id(), FunnelEvent.ORDER_CONFIRMED, "", Instant.now())).isTrue();
		Integer days = jdbc.queryForObject("""
				select count(*) from funnel_daily
				where event = 'order_confirmed' and day >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 2
				""", Integer.class);
		assertThat(days).isGreaterThanOrEqualTo(2);

		mvc.perform(get("/api/admin/funnel").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/funnel")).andExpect(status().isUnauthorized());
		String json = mvc.perform(get("/api/admin/funnel").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		List<Integer> confirmed7 = JsonPath.read(json, "$.steps[?(@.event == 'order_confirmed')].last7");
		List<Integer> confirmed30 = JsonPath.read(json, "$.steps[?(@.event == 'order_confirmed')].last30");
		assertThat(confirmed7).hasSize(1);
		assertThat(confirmed7.getFirst()).isGreaterThanOrEqualTo(1);
		assertThat(confirmed30.getFirst()).isGreaterThanOrEqualTo(confirmed7.getFirst());
		List<String> dailyEvents = JsonPath.read(json, "$.daily[*].event");
		assertThat(dailyEvents).contains("order_confirmed");
	}

}
