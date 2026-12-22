package com.vinhnq.api.auth.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.newsletter.application.NewsletterService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import jakarta.servlet.http.Cookie;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Study and marketing mail is on until the member says no (22/12/2026). Every "no" (the switch in /me, the one-click
 * link, a declined prompt of an older web build) is an opt-out that only the member's own switch-on clears.
 */
class MarketingConsentTest extends IntegrationTestSupport {

	@Autowired
	LoginSuccessHandler handler;

	@Autowired
	NewsletterService newsletter;

	@Test
	void givenPasswordSignUp_whenTheBoxIsTickedOrNot_thenConsentFromSignupOnlyWhenTicked() throws Exception {
		String ticked = uniqueEmail();
		String unticked = uniqueEmail();
		String oldBox = uniqueEmail();

		register(ticked, ",\"marketingConsent\":true").andExpect(status().isAccepted());
		register(unticked, "").andExpect(status().isAccepted());
		register(oldBox, ",\"notifyNewPosts\":true").andExpect(status().isAccepted()); // an older web build

		assertThat(consent(ticked)).containsEntry("marketing_consent_source", "signup_reminder")
			.containsEntry("notify_new_posts", true)
			.containsEntry("marketing_opt_out_at", null);
		assertThat(consent(ticked).get("marketing_consent_at")).isNotNull();
		assertThat(consent(unticked)).containsEntry("marketing_consent_at", null)
			.containsEntry("marketing_consent_source", null)
			.containsEntry("notify_new_posts", false);
		assertThat(consent(oldBox)).containsEntry("marketing_consent_source", "signup_reminder");
	}

	@Test
	void givenGoogleSignUp_whenConsentCookieIsSet_thenOnlyANewAccountConsentsAndTheCookieIsCleared() throws Exception {
		String fresh = uniqueEmail();
		MockHttpServletResponse response = googleSignIn(UUID.randomUUID().toString(), fresh, true);
		assertThat(consent(fresh)).containsEntry("marketing_consent_source", "signup_reminder").containsEntry("notify_new_posts", true);
		Cookie cleared = response.getCookie(LoginSuccessHandler.CONSENT_COOKIE);
		assertThat(cleared).isNotNull();
		assertThat(cleared.getMaxAge()).isZero();

		String noBox = uniqueEmail();
		googleSignIn(UUID.randomUUID().toString(), noBox, false);
		assertThat(consent(noBox)).containsEntry("marketing_consent_at", null);

		AppUser existing = existingUser();
		googleSignIn(existing.googleSub(), existing.email(), true);
		assertThat(consent(existing.email())).containsEntry("marketing_consent_at", null);
	}

	@Test
	void givenAnyMember_whenLoadingMe_thenNoConsentPromptIsAskedAnyMore() throws Exception {
		mvc.perform(get("/api/me").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.marketingPrompt").value(false))
			.andExpect(jsonPath("$.marketingConsentAt").doesNotExist())
			.andExpect(jsonPath("$.marketingOptOutAt").doesNotExist());
	}

	@Test
	void givenAnOlderWebBuild_whenAPromptIsAnswered_thenYesIsRecorded_andNoOrLaterOptsOut() throws Exception {
		AppUser yes = existingUser();
		marketing(yes, "{\"consent\":true,\"source\":\"checkout\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentSource").value("checkout"))
			.andExpect(jsonPath("$.notifyNewPosts").value(false));
		marketing(yes, "{\"consent\":true,\"source\":\"banner\"}").andExpect(status().isBadRequest());
		marketing(yes, "{}").andExpect(status().isBadRequest());

		AppUser no = existingUser();
		dismiss(no);
		assertThat(consent(no.email()).get("marketing_opt_out_at")).isNotNull();
		dismiss(yes);
		assertThat(consent(yes.email())).as("a stale tab does not undo a yes").containsEntry("marketing_opt_out_at", null);
	}

	@Test
	void givenAnOptOut_whenAnythingButTheMailSwitchIsUsed_thenItStaysWithItsTime() throws Exception {
		AppUser member = existingUser();
		marketing(member, "{\"consent\":false,\"source\":\"settings\"}").andExpect(status().isOk());
		jdbc.update("update app_user set marketing_opt_out_at = '2026-12-01T00:00:00Z' where id = ?", member.id());
		Object optedOutAt = consent(member.email()).get("marketing_opt_out_at");

		marketing(member, "{\"consent\":false,\"source\":\"settings\"}").andExpect(status().isOk());
		dismiss(member);
		marketing(member, "{\"consent\":true,\"source\":\"checkout\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingOptOutAt").isNotEmpty());
		mvc.perform(put("/api/me/preferences").with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"notifyNewPosts\":true,\"locale\":\"en\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.notifyNewPosts").value(false));
		googleSignIn(member.googleSub(), member.email(), true);
		assertThat(consent(member.email())).containsEntry("marketing_opt_out_at", optedOutAt)
			.containsEntry("marketing_consent_at", null)
			.containsEntry("notify_new_posts", false);

		marketing(member, "{\"consent\":true,\"source\":\"settings\"}").andExpect(status().isOk());
		assertThat(consent(member.email())).containsEntry("marketing_opt_out_at", null);
	}


	@Test
	void givenWeeklyQuestionLine_whenAgreedFromEachPlacement_thenConsentStoredWithThatSourceAndPromptGone()
			throws Exception {
		for (String source : new String[] { "level_test", "ai_grade", "otto", "daily" }) {
			AppUser member = existingUser();
			marketing(member, "{\"consent\":true,\"source\":\"" + source + "\"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.marketingConsentSource").value(source))
				.andExpect(jsonPath("$.marketingPrompt").value(false));
			assertThat(consent(member.email())).containsEntry("marketing_consent_source", source)
				.containsEntry("marketing_opt_out_at", null);
		}
	}

	@Test
	void givenSettings_whenTogglingConsentOrNewsletter_thenConsentFollows() throws Exception {
		AppUser member = existingUser();
		marketing(member, "{\"consent\":true}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentSource").value("settings"))
			.andExpect(jsonPath("$.notifyNewPosts").value(true));
		mvc.perform(get("/api/me").with(signedInAs(member)))
			.andExpect(jsonPath("$.marketingConsentSource").value("settings"))
			.andExpect(jsonPath("$.marketingPrompt").value(false));
		marketing(member, "{\"consent\":false,\"source\":\"settings\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentAt").doesNotExist())
			.andExpect(jsonPath("$.marketingConsentSource").doesNotExist())
			.andExpect(jsonPath("$.notifyNewPosts").value(false))
			.andExpect(jsonPath("$.marketingOptOutAt").isNotEmpty());
	}

	@Test
	void givenConsentedMember_whenUsingTheOneClickUnsubscribeLink_thenConsentIsWithdrawnAndUndoRestoresIt()
			throws Exception {
		AppUser member = existingUser();
		users.setMarketingConsent(member, true, ConsentSource.PROMPT);
		String url = newsletter.oneClickUrl(member.id());
		String token = URLDecoder.decode(url.substring(url.indexOf("token=") + 6), StandardCharsets.UTF_8);

		mvc.perform(post("/api/newsletter/unsubscribe").param("token", token)
			.contentType(MediaType.APPLICATION_FORM_URLENCODED)
			.content("List-Unsubscribe=One-Click")).andExpect(status().isNoContent());
		assertThat(consent(member.email())).containsEntry("marketing_consent_at", null)
			.containsEntry("marketing_consent_source", null)
			.containsEntry("notify_new_posts", false);
		assertThat(consent(member.email()).get("marketing_opt_out_at")).isNotNull();

		mvc.perform(post("/api/newsletter/resubscribe").param("token", token)).andExpect(status().isNoContent());
		assertThat(consent(member.email())).containsEntry("marketing_consent_source", "settings")
			.containsEntry("marketing_opt_out_at", null)
			.containsEntry("notify_new_posts", true);
	}

	private ResultActions register(String email, String extra) throws Exception {
		return mvc.perform(post("/api/auth/register").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"correct horse battery\",\"name\":\"Trần Minh An\""
					+ extra + "}"));
	}

	private void dismiss(AppUser user) throws Exception {
		mvc.perform(post("/api/me/marketing/dismiss").with(signedInAs(user)).with(xsrf())).andExpect(status().isNoContent());
	}

	private ResultActions marketing(AppUser user, String json) throws Exception {
		return mvc.perform(put("/api/me/marketing").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private Map<String, Object> consent(String email) {
		return jdbc.queryForMap("""
				select marketing_consent_at, marketing_consent_source, marketing_opt_out_at, notify_new_posts
				from app_user where lower(email) = lower(?)""", email);
	}

	private MockHttpServletResponse googleSignIn(String sub, String email, boolean consentCookie) throws Exception {
		MockHttpServletRequest request = new MockHttpServletRequest();
		if (consentCookie) {
			request.setCookies(new Cookie(LoginSuccessHandler.CONSENT_COOKIE, "1"));
		}
		MockHttpServletResponse response = new MockHttpServletResponse();
		Instant now = Instant.now();
		OidcIdToken idToken = new OidcIdToken("id-token", now, now.plusSeconds(3600),
				Map.of("sub", sub, "email", email, "name", "Lê Thu Hà", "email_verified", true));
		var user = new DefaultOidcUser(AuthorityUtils.createAuthorityList("OIDC_USER"), idToken);
		handler.onAuthenticationSuccess(request, response,
				new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
		return response;
	}

}
