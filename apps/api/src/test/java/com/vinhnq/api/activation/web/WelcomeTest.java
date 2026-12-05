package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.activation.application.WelcomeMailService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Welcome step (level, once per account, funnel events) and the one transactional welcome mail. */
class WelcomeTest extends IntegrationTestSupport {

	static final String VERIFY_LINK = "http://localhost:3000/api/auth/verify?token=";

	@Autowired
	WelcomeMailService welcomeMail;

	private ResultActions answer(AppUser user, String json) throws Exception {
		return mvc.perform(post("/api/welcome").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content(json));
	}

	private List<String> welcomeEvents(AppUser user) {
		return jdbc.queryForList("select event || ':' || detail from funnel_event where user_id = ? and event like 'welcome%' order by event",
				String.class, user.id());
	}

	@Test
	void givenNewMember_whenShownThenLevelPicked_thenStoredOnce_reusedOnOnboarding_andEventsRecorded() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/welcome").with(signedInAs(member))).andExpect(status().isOk())
			.andExpect(jsonPath("$.pending").value(true))
			.andExpect(jsonPath("$.level").doesNotExist());
		mvc.perform(post("/api/welcome/shown").with(signedInAs(member)).with(xsrf())).andExpect(status().isOk());
		mvc.perform(post("/api/welcome/shown").with(signedInAs(member)).with(xsrf())).andExpect(status().isOk());
		answer(member, "{\"level\":\"middle\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.level").value("middle"))
			.andExpect(jsonPath("$.pending").value(false))
			.andExpect(jsonPath("$.answeredAt").isNotEmpty());
		mvc.perform(get("/api/onboarding").with(signedInAs(member))).andExpect(jsonPath("$.level").value("middle"));
		assertThat(welcomeEvents(member)).containsExactly("welcome_level:middle", "welcome_shown:");
		// Changing the answer later keeps one row; a skip keeps the earlier level.
		answer(member, "{\"level\":\"SENIOR\"}").andExpect(jsonPath("$.level").value("senior"));
		answer(member, "{}").andExpect(jsonPath("$.level").value("senior"));
	}

	@Test
	void givenNewMember_whenSkipped_thenNotPendingWithoutLevel_andNoLevelEvent_andBadLevel400() throws Exception {
		AppUser member = existingUser();
		answer(member, "{\"level\":\"guru\"}").andExpect(status().isBadRequest());
		mvc.perform(post("/api/welcome").with(signedInAs(member)).with(xsrf())).andExpect(status().isOk())
			.andExpect(jsonPath("$.pending").value(false))
			.andExpect(jsonPath("$.level").doesNotExist());
		assertThat(welcomeEvents(member)).isEmpty();
		mvc.perform(get("/api/welcome")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenMemberOlderThanAWeek_thenWelcomeNotPending() throws Exception {
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '8 days' where id = ?", old.id());
		mvc.perform(get("/api/welcome").with(signedInAs(old))).andExpect(jsonPath("$.pending").value(false));
	}

	@Test
	void givenFirstGoogleSignIn_thenOneWelcomeMail_withThreeTaggedLinks_andNoPromotion_andRepeatsSendNothing() throws Exception {
		AppUser member = existingUser();
		deliverMail();
		List<SentMail> mails = mailbox.welcomesTo(member.email());
		assertThat(mails).hasSize(1);
		SentMail mail = mails.getFirst();
		assertThat(mail.subject()).isEqualTo("Chào mừng bạn đến với SteelReed");
		assertThat(mail.text()).contains("http://localhost:3000/interview/caching-redis/cache-aside-pattern/?ref=email-welcome")
			.contains("http://localhost:3000/architecture/kafka-consumer-group/?ref=email-welcome")
			.contains("http://localhost:3000/practice/sql/wallet-count-per-user/?ref=email-welcome")
			.contains("Đội ngũ SteelReed")
			.doesNotContainIgnoringCase("voucher")
			.doesNotContain("Test User");
		assertThat(mail.listUnsubscribe()).isNull();
		// Transactional: not counted in the monthly marketing cap.
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class, member.id()))
			.isZero();

		// Google linked again / a replayed event / a second sign-in: still one mail.
		assertThat(welcomeMail.send(member.id())).isFalse();
		users.upsert(new com.vinhnq.api.user.domain.GoogleProfile(member.googleSub(), member.email(), "Test User",
				"https://example.com/a.png", true));
		deliverMail();
		assertThat(mailbox.welcomesTo(member.email())).hasSize(1);
	}

	@Test
	void givenPasswordSignup_thenWelcomeOnlyAfterVerification_inTheAccountLanguage_once() throws Exception {
		String email = uniqueEmail();
		mvc.perform(post("/api/auth/register").with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"correct horse battery\",\"name\":\"Lan\",\"locale\":\"en\"}"))
			.andExpect(status().isAccepted());
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);
		assertThat(mailbox.welcomesTo(email)).isEmpty();

		mvc.perform(get("/api/auth/verify").param("token", token)).andExpect(status().isFound());
		deliverMail();
		List<SentMail> mails = mailbox.welcomesTo(email);
		assertThat(mails).hasSize(1);
		assertThat(mails.getFirst().subject()).isEqualTo("Welcome to SteelReed");
		assertThat(mails.getFirst().text()).contains("http://localhost:3000/en/practice/sql/wallet-count-per-user/?ref=email-welcome")
			.contains("The SteelReed team");

		mvc.perform(get("/api/auth/verify").param("token", token));
		deliverMail();
		assertThat(mailbox.welcomesTo(email)).hasSize(1);
	}

	@Test
	void givenLongTimeMember_whenVerifiedAgain_thenNoWelcomeMail() throws Exception {
		AppUser old = existingUser();
		deliverMail();
		jdbc.update("delete from welcome_mail where user_id = ?", old.id());
		jdbc.update("update app_user set created_at = now() - interval '30 days' where id = ?", old.id());
		assertThat(welcomeMail.send(old.id())).isFalse();
	}

}
