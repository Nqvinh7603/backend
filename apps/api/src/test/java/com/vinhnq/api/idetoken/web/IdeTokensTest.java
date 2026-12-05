package com.vinhnq.api.idetoken.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Given a member with a plugin token, When the IDE calls the API with {@code Authorization: Bearer}, Then it works on
 * /api/code/** only (no CSRF needed there), and revoked, expired, malformed or disabled-account tokens are a 401.
 */
class IdeTokensTest extends IntegrationTestSupport {

	static final String FREE = "sua-ai-phan-trang-lech-mot";

	static final String PRO = "bat-bien-equals-hashcode-va-final";

	@Autowired
	JsonMapper json;

	@BeforeEach
	void runnerOnline() {
		jdbc.update("""
				insert into code_runner (id, slots, busy) values ('test-runner', 2, 0)
				on conflict (id) do update set seen_at = now(), slots = 2
				""");
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("update code_job set status = 'FAILED' where status in ('QUEUED', 'RUNNING')");
	}

	private JsonNode create(AppUser user, String name) throws Exception {
		String body = mvc.perform(post("/api/me/ide-tokens").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\"}"))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		return json.readTree(body);
	}

	private static String bearer(String token) {
		return "Bearer " + token;
	}

	@Test
	void givenNewToken_whenPluginCallsCodeApi_thenItIsTheMember_andTheSecretIsShownOnce() throws Exception {
		AppUser user = existingUser();
		JsonNode created = create(user, "MacBook IntelliJ");
		String token = created.get("token").asText();
		assertThat(token).matches("sr_[A-Za-z0-9_-]{43}");
		assertThat(created.get("info").get("prefix").asText()).isEqualTo(token.substring(0, 9));

		mvc.perform(get("/api/code/session").header("Authorization", bearer(token)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.name").value(user.name()))
			.andExpect(jsonPath("$.pro").value(false));
		mvc.perform(get("/api/code/exercises").header("Authorization", bearer(token))).andExpect(status().isOk());

		String list = mvc.perform(get("/api/me/ide-tokens").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].name").value("MacBook IntelliJ"))
			.andExpect(jsonPath("$[0].lastUsedAt").isNotEmpty())
			.andReturn().getResponse().getContentAsString();
		assertThat(list).doesNotContain(token.substring(3));
		Integer stored = jdbc.queryForObject("select count(*) from ide_token where token_hash like ?", Integer.class,
				"%" + token.substring(3) + "%");
		assertThat(stored).isZero();
	}

	@Test
	void givenToken_whenQueuingRuns_thenNoCsrfNeeded_andProRulesStayTheSameAsOnTheWeb() throws Exception {
		AppUser user = existingUser();
		// Pro trial of the day already used up (the trial itself is covered in CodeRunTest).
		jdbc.update("""
				insert into pro_trial_use (user_id, day, kind, item)
				select ?, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'CODE', 'other-' || n from generate_series(1, 3) n
				""", user.id());
		String token = create(user, "vscode").get("token").asText();
		mvc.perform(post("/api/code/runs").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
			.content("{\"exercise\":\"" + FREE + "\",\"mode\":\"RUN\",\"source\":\"class Main {}\"}"))
			.andExpect(status().isAccepted());
		mvc.perform(post("/api/code/runs").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
			.content("{\"exercise\":\"" + PRO + "\",\"mode\":\"RUN\",\"source\":\"class Main {}\"}"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
	}

	@Test
	void givenToken_whenUsedOutsideTheCodeApi_thenIgnored_soItCannotTouchTheAccount() throws Exception {
		AppUser user = existingUser();
		String token = create(user, "x").get("token").asText();
		mvc.perform(get("/api/me").header("Authorization", bearer(token))).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/me/ide-tokens").header("Authorization", bearer(token))).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/me/ide-tokens").header("Authorization", bearer(token))
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"evil\"}"))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenRevokedExpiredMalformedOrDisabled_thenEach401() throws Exception {
		AppUser user = existingUser();
		JsonNode revoked = create(user, "old");
		mvc.perform(delete("/api/me/ide-tokens/" + revoked.get("info").get("id").asLong()).with(signedInAs(user)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/code/session").header("Authorization", bearer(revoked.get("token").asText())))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"));

		JsonNode expired = create(user, "expired");
		jdbc.update("update ide_token set expires_at = now() - interval '1 second' where id = ?",
				expired.get("info").get("id").asLong());
		mvc.perform(get("/api/code/session").header("Authorization", bearer(expired.get("token").asText())))
			.andExpect(status().isUnauthorized());

		for (String bad : new String[] { "sr_short", "nope", "sr_" + "A".repeat(43) }) {
			mvc.perform(get("/api/code/session").header("Authorization", bearer(bad))).andExpect(status().isUnauthorized());
		}

		String live = create(user, "live").get("token").asText();
		setStatus(user.id(), UserStatus.DISABLED);
		mvc.perform(get("/api/code/session").header("Authorization", bearer(live))).andExpect(status().isUnauthorized());
	}

	@Test
	void givenFiveActiveTokens_whenCreatingASixth_then409_andOthersCannotRevokeMine() throws Exception {
		AppUser user = existingUser();
		long first = 0;
		for (int i = 0; i < 5; i++) {
			long id = create(user, "t" + i).get("info").get("id").asLong();
			first = first == 0 ? id : first;
		}
		mvc.perform(post("/api/me/ide-tokens").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"sixth\"}"))
			.andExpect(status().isConflict());
		mvc.perform(delete("/api/me/ide-tokens/" + first).with(signedInAs(existingUser())).with(xsrf()))
			.andExpect(status().isNotFound());
		mvc.perform(post("/api/me/ide-tokens").with(signedInAs(user)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}"))
			.andExpect(status().isBadRequest());
	}

}
