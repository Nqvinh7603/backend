package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.activation.application.ReturnTracker;
import com.vinhnq.api.activation.application.WelcomeService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Mandatory onboarding (V50): every new account is {@code required} until it finishes or skips the flow, whatever way
 * it signed in; accounts from before V50 and accounts older than a week are never forced; the session check the web
 * proxy makes on every members-only page carries the flag; funnel events per step.
 */
class OnboardingFlowTest extends IntegrationTestSupport {

	@Autowired
	WelcomeService welcome;

	@Autowired
	ReturnTracker returns;

	private ResultActions postAs(AppUser user, String path, String json) throws Exception {
		return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
			.with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private List<String> events(AppUser user, String like) {
		return jdbc.queryForList("select event || ':' || detail from funnel_event where user_id = ? and event like ? order by event, detail",
				String.class, user.id(), like);
	}

	@Test
	void givenNewAccount_thenRequired_andSessionCheckSaysOnboarding_untilFinished() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/welcome").with(signedInAs(member)))
			.andExpect(jsonPath("$.required").value(true))
			.andExpect(jsonPath("$.onboardedAt").doesNotExist());
		mvc.perform(get("/api/auth/session").with(signedInAs(member))).andExpect(jsonPath("$.onboarding").value(true));

		postAs(member, "/api/welcome", "{\"level\":\"middle\",\"goal\":\"two_weeks\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.level").value("middle"))
			.andExpect(jsonPath("$.goal").value("two_weeks"))
			// Answering step 1 is not finishing the flow.
			.andExpect(jsonPath("$.required").value(true));

		postAs(member, "/api/welcome/done", "{\"skipped\":false}").andExpect(status().isOk())
			.andExpect(jsonPath("$.required").value(false))
			.andExpect(jsonPath("$.onboardedAt").isNotEmpty());
		mvc.perform(get("/api/auth/session").with(signedInAs(member))).andExpect(jsonPath("$.onboarding").value(false));
		// Finishing twice records one event.
		postAs(member, "/api/welcome/done", "{}").andExpect(status().isOk());
		assertThat(events(member, "onboarding_done")).containsExactly("onboarding_done:done");
	}

	@Test
	void givenNewAccount_whenSkipped_thenNotRequired_andSkipCounted_andGoalKept() throws Exception {
		AppUser member = existingUser();
		postAs(member, "/api/welcome", "{\"goal\":\"LEARNING\"}").andExpect(jsonPath("$.goal").value("learning"));
		postAs(member, "/api/welcome", "{\"level\":\"junior\"}").andExpect(jsonPath("$.goal").value("learning"));
		postAs(member, "/api/welcome/done", "{\"skipped\":true}").andExpect(jsonPath("$.required").value(false));
		assertThat(events(member, "onboarding_done")).containsExactly("onboarding_done:skipped");
		postAs(member, "/api/welcome", "{\"goal\":\"someday\"}").andExpect(status().isBadRequest());
	}

	@Test
	void givenExistingMembers_thenNeverForced() throws Exception {
		// Accounts that existed before V50 got onboarded_at from the migration.
		AppUser before = existingUser();
		jdbc.update("insert into onboarding (user_id, onboarded_at) values (?, now()) on conflict (user_id) do update set onboarded_at = now()",
				before.id());
		mvc.perform(get("/api/welcome").with(signedInAs(before))).andExpect(jsonPath("$.required").value(false));
		// A week after sign-up nobody is sent through it any more.
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '8 days' where id = ?", old.id());
		assertThat(welcome.required(old.id())).isFalse();
		mvc.perform(get("/api/auth/session").with(signedInAs(old))).andExpect(jsonPath("$.onboarding").value(false));
	}

	@Test
	void givenFirstCardAndStarterClick_thenBrowserEventsAccepted() throws Exception {
		AppUser member = existingUser();
		postAs(member, "/api/funnel/events", "{\"event\":\"first_card_learned\",\"detail\":\"remembered\"}")
			.andExpect(status().isNoContent());
		postAs(member, "/api/funnel/events", "{\"event\":\"starter_mail_clicked\",\"detail\":\"day1\"}")
			.andExpect(status().isNoContent());
		// Server-only events cannot be forged from the browser.
		postAs(member, "/api/funnel/events", "{\"event\":\"onboarding_done\",\"detail\":\"done\"}")
			.andExpect(status().isBadRequest());
		postAs(member, "/api/funnel/events", "{\"event\":\"returned_day2\"}").andExpect(status().isBadRequest());
		assertThat(events(member, "%")).filteredOn(e -> !e.startsWith("signup"))
			.containsExactly("first_card_learned:remembered", "starter_mail_clicked:day1");
	}

	@Test
	void givenTheAiCardOfAQuestionPage_whenViewedSubmittedOrUpsellClicked_thenTheThreeBrowserEventsAreRecorded()
			throws Exception {
		AppUser member = existingUser();
		for (String body : new String[] { "{\"event\":\"ai_card_viewed\",\"detail\":\"free\"}",
				"{\"event\":\"ai_card_submitted\",\"detail\":\"free\"}",
				"{\"event\":\"ai_card_upsell_clicked\",\"detail\":\"quota\"}" }) {
			postAs(member, "/api/funnel/events", body).andExpect(status().isNoContent());
		}
		assertThat(events(member, "ai_card%")).containsExactlyInAnyOrder("ai_card_viewed:free",
				"ai_card_submitted:free", "ai_card_upsell_clicked:quota");
	}

	@Test
	void givenMembersWhoSignedUpYesterday_whenTracked_thenOnlyTheActiveOnesCountAsReturned_once() {
		AppUser back = existingUser();
		AppUser quiet = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '1 day', last_login_at = now() - interval '1 day' where id in (?, ?)",
				back.id(), quiet.id());
		// Active today: a question read today (Vietnam day).
		jdbc.update("insert into question_read (user_id, day, question, first_at) values (?, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'java-core/x', now())",
				back.id());

		returns.run(Instant.now());
		returns.run(Instant.now());

		assertThat(events(back, "returned_day2")).containsExactly("returned_day2:");
		assertThat(events(quiet, "returned_day2")).isEmpty();
	}

	@Test
	void givenNoSession_thenWelcomeEndpoints401() throws Exception {
		mvc.perform(post("/api/welcome/done").with(xsrf())).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/upsell").with(xsrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isUnauthorized());
	}

}
