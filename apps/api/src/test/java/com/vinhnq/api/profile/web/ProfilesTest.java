package com.vinhnq.api.profile.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.profile.application.LeaderboardService;
import com.vinhnq.api.rbac.domain.SystemRole;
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
	void givenPublicPrivateHiddenAndStaffLearners_whenLeaderboardRebuilt_thenEveryoneByNameExceptHiddenAndStaff()
			throws Exception {
		// Given: long streaks nobody else in the test database reaches (all-time streak board).
		AppUser privateMember = existingUser();
		progress(privateMember, 301, 1, 0);
		progress(user, 302, 1, 0);
		save(user, username, true).andExpect(status().isOk());
		AppUser hidden = existingUser();
		progress(hidden, 303, 1, 0);
		hide(hidden, true).andExpect(status().isOk()).andExpect(jsonPath("$.leaderboardHidden").value(true));
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser owner = existingUser(SystemRole.OWNER);
		progress(admin, 304, 1, 0);
		progress(owner, 305, 1, 0);
		AppUser unnamed = existingUser();
		jdbc.update("update app_user set name = '' where id = ?", unnamed.id());
		progress(unnamed, 306, 1, 0);

		// When
		leaderboard.rebuild(Instant.now());
		String body = board("all", "streak");

		// Then: the public profile by full name with a link; the private member by short name ("User T.") and avatar,
		// without a link.
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 302)].username")).contains(username);
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 302)].name")).containsExactly("Test User");
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.value == 301)].username")).containsOnlyNulls();
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 301)].name")).containsExactly("User T.");
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 301)].avatarUrl"))
			.containsExactly("https://example.com/a.png");
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 301)].alias"))
			.containsExactly(aliases.of(privateMember.id()));
		// And: an empty name falls back to the alias only.
		String alias = aliases.of(unnamed.id());
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 306)].alias")).containsExactly(alias);
		assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.value == 306)].name")).containsOnlyNulls();
		assertThat(alias).matches("[0-9A-Z]{6}").doesNotContain(Long.toString(unnamed.id()));
		// And: hidden, admin and owner are on no board.
		for (int excluded : new int[] { 303, 304, 305 }) {
			assertThat((List<Object>) JsonPath.read(body, "$.items[?(@.value == " + excluded + ")]")).isEmpty();
		}
		assertThat(jdbc.queryForObject("select count(*) from leaderboard_entry where user_id in (?, ?, ?)",
				Integer.class, hidden.id(), admin.id(), owner.id()))
			.isZero();
		// And: no emails or ids in the payload.
		assertThat(body).doesNotContain(privateMember.email()).doesNotContain(hidden.email())
			.doesNotContain(admin.email()).doesNotContain("\"id\"").doesNotContain("userId");

		// And: the member sees their own alias and standing, so the web can mark "Bạn".
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(privateMember)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
			.andExpect(jsonPath("$.alias").value(aliases.of(privateMember.id())))
			.andExpect(jsonPath("$.username").doesNotExist())
			.andExpect(jsonPath("$.hidden").value(false))
			.andExpect(jsonPath("$.listed").value(true))
			.andExpect(jsonPath("$.noticeDismissed").value(false))
			.andExpect(jsonPath("$.standings[?(@.period == 'ALL' && @.metric == 'STREAK')].value").value(301));
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(hidden)))
			.andExpect(jsonPath("$.hidden").value(true))
			.andExpect(jsonPath("$.listed").value(false))
			.andExpect(jsonPath("$.standings", hasSize(0)));
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(admin))).andExpect(jsonPath("$.listed").value(false));
		mvc.perform(get("/api/me/leaderboard")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/leaderboard").param("period", "year")).andExpect(status().isBadRequest());
	}

	@Test
	void givenListedMember_whenDismissingTheNotice_thenStaysListedAndNeverAsksAgain() throws Exception {
		progress(user, 320, 1, 0);
		leaderboard.rebuild(Instant.now());

		mvc.perform(post("/api/me/leaderboard/notice/dismiss").with(signedInAs(user)).with(xsrf()))
			.andExpect(status().isNoContent());

		mvc.perform(get("/api/me/leaderboard").with(signedInAs(user)))
			.andExpect(jsonPath("$.noticeDismissed").value(true))
			.andExpect(jsonPath("$.hidden").value(false))
			.andExpect(jsonPath("$.listed").value(true));
		assertThat(position(user)).isNotNull();
		mvc.perform(post("/api/me/leaderboard/notice/dismiss").with(xsrf())).andExpect(status().isUnauthorized());
	}

	@Test
	void givenListedMember_whenChoosingHideOnTheNotice_thenOffEveryBoardAtOnceAndDismissed() throws Exception {
		progress(user, 321, 1, 0);
		leaderboard.rebuild(Instant.now());
		assertThat(position(user)).isNotNull();

		mvc.perform(post("/api/me/leaderboard/notice/hide").with(signedInAs(user)).with(xsrf()))
			.andExpect(status().isNoContent());

		assertThat(position(user)).isNull();
		mvc.perform(get("/api/me/leaderboard").with(signedInAs(user)))
			.andExpect(jsonPath("$.hidden").value(true))
			.andExpect(jsonPath("$.noticeDismissed").value(true))
			.andExpect(jsonPath("$.listed").value(false));
		mvc.perform(get("/api/me/profile").with(signedInAs(user))).andExpect(jsonPath("$.leaderboardHidden").value(true));
		leaderboard.rebuild(Instant.now());
		assertThat(position(user)).isNull();
	}

	@Test
	void givenPublicProfileOnTheBoard_whenItGoesPrivateOrHides_thenUnlinkedAtOnceThenGone() throws Exception {
		// Given
		progress(user, 310, 1, 0);
		save(user, username, true).andExpect(status().isOk());
		leaderboard.rebuild(Instant.now());
		assertThat(board("all", "streak")).contains(username);

		// When: private (names are read live, no rebuild needed)
		save(user, null, false).andExpect(status().isOk());

		// Then
		String body = board("all", "streak");
		assertThat(body).doesNotContain(username);
		assertThat((List<String>) JsonPath.read(body, "$.items[?(@.value == 310)].name")).containsExactly("User T.");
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
