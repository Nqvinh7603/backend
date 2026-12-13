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
 * Consent to marketing email: given only by an explicit act (the unticked sign-up box, password or Google; the home
 * prompt; the /me toggle), withdrawn by any opt-out (prompt "no", /me, the one-click unsubscribe link).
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
	void givenNewMember_whenAnsweringTheHomePrompt_thenYesConsentsNoOptsOutAndLaterSnoozes7Days() throws Exception {
		AppUser yes = existingUser();
		AppUser no = existingUser();
		AppUser later = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(yes)))
			.andExpect(jsonPath("$.marketingPrompt").value(true))
			.andExpect(jsonPath("$.marketingConsentAt").doesNotExist());

		marketing(yes, "{\"consent\":true,\"source\":\"prompt\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentSource").value("prompt"))
			.andExpect(jsonPath("$.marketingConsentAt").isNotEmpty())
			.andExpect(jsonPath("$.notifyNewPosts").value(false)) // the prompt asks about offers, not new posts
			.andExpect(jsonPath("$.marketingPrompt").value(false));
		marketing(no, "{\"consent\":false,\"source\":\"prompt\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentAt").doesNotExist())
			.andExpect(jsonPath("$.marketingOptOutAt").isNotEmpty())
			.andExpect(jsonPath("$.marketingPrompt").value(false));
		mvc.perform(get("/api/me").with(signedInAs(no))).andExpect(jsonPath("$.marketingPrompt").value(false));

		// Given the offer line on the checkout page or under a Pro lock, Then consent is stored with that source, offers only.
		AppUser offer = existingUser();
		marketing(offer, "{\"consent\":true,\"source\":\"checkout\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentSource").value("checkout"))
			.andExpect(jsonPath("$.notifyNewPosts").value(false));
		AppUser locked = existingUser();
		marketing(locked, "{\"consent\":true,\"source\":\"paywall\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.marketingConsentSource").value("paywall"));
		marketing(offer, "{\"consent\":true,\"source\":\"banner\"}").andExpect(status().isBadRequest());

		mvc.perform(post("/api/me/marketing/dismiss").with(signedInAs(later)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/me").with(signedInAs(later))).andExpect(jsonPath("$.marketingPrompt").value(false));
		assertThat(consent(later.email())).containsEntry("marketing_consent_at", null).containsEntry("marketing_opt_out_at", null);
		jdbc.update("update app_user set marketing_prompt_dismissed_at = now() - interval '6 days' where id = ?", later.id());
		mvc.perform(get("/api/me").with(signedInAs(later))).andExpect(jsonPath("$.marketingPrompt").value(false));
		jdbc.update("update app_user set marketing_prompt_dismissed_at = now() - interval '8 days' where id = ?", later.id());
		mvc.perform(get("/api/me").with(signedInAs(later))).andExpect(jsonPath("$.marketingPrompt").value(true));

		marketing(yes, "{\"consent\":true,\"source\":\"email\"}").andExpect(status().isBadRequest());
		marketing(yes, "{}").andExpect(status().isBadRequest());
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
	void givenOptedOutOrConsentedMember_thenNoPlacementAsksAgain() throws Exception {
		AppUser optedOut = existingUser();
		marketing(optedOut, "{\"consent\":false,\"source\":\"settings\"}").andExpect(status().isOk());
		jdbc.update("update app_user set marketing_prompt_dismissed_at = now() - interval '60 days' where id = ?",
				optedOut.id());
		mvc.perform(get("/api/me").with(signedInAs(optedOut))).andExpect(jsonPath("$.marketingPrompt").value(false));
		assertThat(consent(optedOut.email())).containsEntry("marketing_consent_at", null);

		AppUser consented = existingUser();
		marketing(consented, "{\"consent\":true,\"source\":\"otto\"}").andExpect(status().isOk());
		mvc.perform(get("/api/me").with(signedInAs(consented))).andExpect(jsonPath("$.marketingPrompt").value(false));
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

		// Switching the newsletter on is an explicit opt-in: consent from settings, the opt-out cleared.
		mvc.perform(put("/api/me/preferences").with(signedInAs(member)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"notifyNewPosts\":true}")).andExpect(status().isOk());
		assertThat(consent(member.email())).containsEntry("marketing_consent_source", "settings")
			.containsEntry("marketing_opt_out_at", null);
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
