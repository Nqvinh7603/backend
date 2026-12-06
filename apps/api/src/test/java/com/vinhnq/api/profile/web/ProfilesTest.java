package com.vinhnq.api.profile.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.profile.application.LeaderboardService;
import com.vinhnq.api.shared.security.MemberAlias;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

@SuppressWarnings("unchecked")
class ProfilesTest extends IntegrationTestSupport {

	@Autowired
	LeaderboardService leaderboard;

	@Autowired
	MemberAlias aliases;

	private AppUser user;

	private String username;

	@BeforeEach
	void setUp() {
		user = existingUser();
		username = "u" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
	}

	@Test
	void givenNewAccount_whenReadingSettings_thenPrivateWithoutUsername() throws Exception {
		mvc.perform(get("/api/me/profile").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.isPublic").value(false))
			.andExpect(jsonPath("$.username").doesNotExist());
	}

	@Test
	void givenInvalidOrReservedUsernames_whenSaving_then400WithCodes() throws Exception {
		save(user, "ab", true).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("username_invalid"));
		save(user, "-abc", false).andExpect(jsonPath("$.error").value("username_invalid"));
		save(user, "a b c", false).andExpect(jsonPath("$.error").value("username_invalid"));
		save(user, "admin", false).andExpect(jsonPath("$.error").value("username_reserved"));
		save(user, "leaderboard", false).andExpect(jsonPath("$.error").value("username_reserved"));
		save(user, null, true).andExpect(jsonPath("$.error").value("username_required"));
	}

	@Test
	void givenTakenUsername_whenAnotherUserPicksIt_then409() throws Exception {
		save(user, username, false).andExpect(status().isOk());

		save(existingUser(), username.toUpperCase(), false).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("username_taken"));
	}

	@Test
	void givenPrivateProfile_whenAnyoneOpensIt_then404() throws Exception {
		save(user, username, false).andExpect(status().isOk());

		mvc.perform(get("/api/profiles/" + username)).andExpect(status().isNotFound());
		mvc.perform(get("/api/profiles/nobody-" + username)).andExpect(status().isNotFound());
	}

	@Test
	void givenPublicProfileWithProgress_whenOpened_thenStatsComputedOnTheServer() throws Exception {
		progress(user, 3, 4, 2);
		save(user, username, true).andExpect(status().isOk()).andExpect(jsonPath("$.isPublic").value(true));

		mvc.perform(get("/api/profiles/" + username.toUpperCase()))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("public")))
			.andExpect(jsonPath("$.username").value(username))
			.andExpect(jsonPath("$.name").value("Test User"))
			.andExpect(jsonPath("$.stats.streak").value(3))
			.andExpect(jsonPath("$.stats.questionsLearned").value(4))
			.andExpect(jsonPath("$.stats.vocabLearned").value(2))
			.andExpect(jsonPath("$.stats.postsRead", hasSize(2)))
			.andExpect(jsonPath("$.stats.activity", hasSize(14)))
			.andExpect(jsonPath("$.joinedAt").isNotEmpty());
		assertThat(jdbc.queryForObject("select streak from profile_stats where user_id = ?", Integer.class, user.id()))
			.isEqualTo(3);

		save(user, null, false).andExpect(status().isOk());
		mvc.perform(get("/api/profiles/" + username)).andExpect(status().isNotFound());
	}

	@Test
	void givenPublicPrivateAndHiddenLearners_whenLeaderboardRebuilt_thenPrivateShowAsAliasAndHiddenAreLeftOut()
			throws Exception {
		// Given: three long streaks nobody else in the test database reaches (all-time streak board).
		AppUser anonymous = existingUser();
		progress(anonymous, 301, 1, 0);
		progress(user, 302, 1, 0);
		save(user, username, true).andExpect(status().isOk());
		AppUser hidden = existingUser();
		progress(hidden, 303, 1, 0);
		hide(hidden, true).andExpect(status().isOk()).andExpect(jsonPath("$.leaderboardHidden").value(true));

		// When
		leaderboard.rebuild(Instant.now());
		String body = board("all", "streak");

		// Then: the public profile by name, the private member under an alias only, the hidden one nowhere.
		String alias = aliases.of(anonymous.id());
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 302)].username")).contains(username);
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.username == '" + username + "')].alias"))
			.containsOnlyNulls();
		assertThat((List<Integer>) JsonPath.read(body, "$.items[?(@.alias == '" + alias + "')].value"))
			.containsExactly(301);
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.alias == '" + alias + "')].username"))
			.containsOnlyNulls();
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.alias == '" + alias + "')].name")).containsOnlyNulls();
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.alias == '" + alias + "')].avatarUrl"))
			.containsOnlyNulls();
		assertThat(alias).matches("[0-9A-Z]{6}").doesNotContain(Long.toString(anonymous.id()));
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.alias == '" + aliases.of(hidden.id()) + "')]"))
			.isEmpty();
		assertThat(body).doesNotContain(anonymous.email()).doesNotContain(hidden.email()).doesNotContain("\"id\"")
			.doesNotContain("userId");
		assertThat(jdbc.queryForObject("select count(*) from leaderboard_entry where user_id = ?", Integer.class,
				hidden.id()))
			.isZero();

		// And: the member sees their own alias and standing, so the web can mark "Bạn".
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(anonymous)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
			.andExpect(jsonPath("$.alias").value(alias))
			.andExpect(jsonPath("$.username").doesNotExist())
			.andExpect(jsonPath("$.hidden").value(false))
			.andExpect(jsonPath("$.standings[?(@.period == 'ALL' && @.metric == 'STREAK')].value").value(301));
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(hidden)))
			.andExpect(jsonPath("$.hidden").value(true))
			.andExpect(jsonPath("$.standings", hasSize(0)));
		mvc.perform(get("/api/me/leaderboard")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/leaderboard").param("period", "year")).andExpect(status().isBadRequest());
	}

	@Test
	void givenPublicProfileOnTheBoard_whenItGoesPrivateOrHides_thenAnonymousAtOnceThenGone() throws Exception {
		// Given
		progress(user, 310, 1, 0);
		save(user, username, true).andExpect(status().isOk());
		leaderboard.rebuild(Instant.now());
		assertThat(board("all", "streak")).contains(username).doesNotContain(aliases.of(user.id()));

		// When: private (names are read live, no rebuild needed)
		save(user, null, false).andExpect(status().isOk());

		// Then
		String body = board("all", "streak");
		assertThat(body).doesNotContain(username).contains(aliases.of(user.id()));
		assertThat(position(user)).isNotNull();

		// When: hidden
		hide(user, true).andExpect(status().isOk());

		// Then: off the board at once and after the next rebuild; showing again puts them back.
		assertThat(position(user)).isNull();
		leaderboard.rebuild(Instant.now());
		assertThat(position(user)).isNull();
		hide(user, false).andExpect(status().isOk()).andExpect(jsonPath("$.leaderboardHidden").value(false));
		leaderboard.rebuild(Instant.now());
		assertThat(position(user)).isNotNull();
	}

	@Test
	void givenProgressLastSavedTenDaysAgo_whenRebuilt_thenOnAllTimeBoardsButNotWeeklyOnes() throws Exception {
		progress(user, 3, 5, 0);
		jdbc.update("update user_progress set updated_at = now() - interval '10 days' where user_id = ?", user.id());

		leaderboard.rebuild(Instant.now());

		assertThat(position(user)).isNotNull();
		assertThat(jdbc.queryForObject("select count(*) from leaderboard_entry where user_id = ? and period = 'WEEK'",
				Integer.class, user.id()))
			.isZero();
	}

	@Test
	void givenNewAccount_whenReadingSettings_thenNotHiddenFromTheLeaderboard() throws Exception {
		mvc.perform(get("/api/me/profile").with(signedInAs(user)))
			.andExpect(jsonPath("$.leaderboardHidden").value(false));
		// An older client that does not send the switch keeps it as it is.
		hide(user, true).andExpect(status().isOk());
		save(user, username, false).andExpect(jsonPath("$.leaderboardHidden").value(true));
	}

	private String board(String period, String metric) throws Exception {
		return mvc.perform(get("/api/leaderboard").param("period", period).param("metric", metric))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.computedAt").isNotEmpty())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private ResultActions hide(AppUser who, boolean hidden) throws Exception {
		return mvc.perform(put("/api/me/profile").with(signedInAs(who))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"isPublic\":false,\"leaderboardHidden\":" + hidden + "}"));
	}

	private Integer position(AppUser who) {
		return jdbc.query("select position from leaderboard_entry where period = 'ALL' and metric = 'STREAK' and user_id = ?",
				rs -> rs.next() ? rs.getInt(1) : null, who.id());
	}

	@Test
	void givenManyRankedUsers_whenPaging_thenCursorIsLastPosition() throws Exception {
		for (int i = 0; i < 22; i++) {
			AppUser learner = existingUser();
			progress(learner, 1, 1000 + i, 0);
			save(learner, username + i, true).andExpect(status().isOk());
		}
		leaderboard.rebuild(Instant.now());

		String first = mvc.perform(get("/api/leaderboard").param("period", "all").param("metric", "questions"))
			.andExpect(jsonPath("$.items", hasSize(20)))
			.andExpect(jsonPath("$.items[0].username").value(username + 21))
			.andExpect(jsonPath("$.items[0].rank").value(1))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Integer cursor = JsonPath.read(first, "$.nextCursor");
		mvc.perform(get("/api/leaderboard").param("period", "all")
			.param("metric", "questions")
			.param("cursor", String.valueOf(cursor))).andExpect(jsonPath("$.items[0].position").value(cursor + 1));
	}

	private ResultActions save(AppUser who, String name, boolean isPublic) throws Exception {
		return mvc.perform(put("/api/me/profile").with(signedInAs(who))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{" + (name == null ? "" : "\"username\":\"" + name + "\",") + "\"isPublic\":" + isPublic + "}"));
	}

	/** A Store document with {@code streakDays} active days ending today, questions and vocab cards. */
	private void progress(AppUser who, int streakDays, int questions, int vocab) {
		LocalDate today = LocalDate.now(ZoneOffset.ofHours(14));
		long now = System.currentTimeMillis();
		StringBuilder days = new StringBuilder();
		for (int i = 0; i < streakDays; i++) {
			days.append(i == 0 ? "" : ",")
				.append("\"")
				.append(today.minusDays(i))
				.append("\":{\"cards\":2,\"topics\":0,\"code\":0}");
		}
		StringBuilder cards = new StringBuilder();
		for (int i = 0; i < questions; i++) {
			cards.append(i == 0 ? "" : ",").append("\"kb-q").append(i).append("\":{\"box\":1,\"due\":0,\"at\":").append(now).append("}");
		}
		for (int i = 0; i < vocab; i++) {
			cards.append(cards.isEmpty() ? "" : ",").append("\"vocab-t").append(i).append("\":{\"box\":1,\"due\":0}");
		}
		String data = "{\"version\":1,\"nodes\":{},\"reading\":{\"post-a\":{\"percent\":95,\"at\":1},\"post-b\":{\"percent\":10,\"at\":1}},"
				+ "\"learned\":{\"post-c\":1},\"days\":{" + days + "},\"cards\":{" + cards + "}}";
		jdbc.update("insert into user_progress (user_id, data, version) values (?, cast(? as jsonb), 1)"
				+ " on conflict (user_id) do update set data = excluded.data, version = user_progress.version + 1",
				who.id(), data);
	}

}
