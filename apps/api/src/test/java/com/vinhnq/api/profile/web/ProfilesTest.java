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
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class ProfilesTest extends IntegrationTestSupport {

	@Autowired
	LeaderboardService leaderboard;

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
	void givenPublicAndPrivateLearners_whenLeaderboardRebuilt_thenOnlyPublicRankedAndPaged() throws Exception {
		AppUser hidden = existingUser();
		progress(hidden, 9, 50, 0);
		progress(user, 5, 30, 0);
		save(user, username, true).andExpect(status().isOk());
		String other = username + "x";
		AppUser second = existingUser();
		progress(second, 2, 40, 0);
		save(second, other, true).andExpect(status().isOk());

		leaderboard.rebuild(Instant.now());

		mvc.perform(get("/api/leaderboard").param("period", "all").param("metric", "questions"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.computedAt").isNotEmpty());
		Integer secondPosition = position(second);
		Integer userPosition = position(user);
		assertThat(secondPosition).isNotNull();
		assertThat(userPosition).isNotNull().isGreaterThan(secondPosition);
		assertThat(jdbc.queryForObject("select count(*) from leaderboard_entry where user_id = ?", Integer.class,
				hidden.id()))
			.isZero();
		mvc.perform(get("/api/leaderboard").param("period", "week").param("metric", "streak"))
			.andExpect(status().isOk());
		mvc.perform(get("/api/leaderboard").param("period", "year")).andExpect(status().isBadRequest());

		save(user, null, false).andExpect(status().isOk());
		assertThat(position(user)).isNull();
	}

	private Integer position(AppUser who) {
		return jdbc.query("select position from leaderboard_entry where period = 'ALL' and metric = 'QUESTIONS' and user_id = ?",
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
