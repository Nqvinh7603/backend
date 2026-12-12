package com.vinhnq.api.duel;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import tools.jackson.databind.JsonNode;

/**
 * "Đấu nhanh 1v1" end to end: a real server port, real WebSocket clients holding real SESSION cookies, rooms in memory
 * (no REDIS_URL). Timers are shortened so a full duel takes a few seconds.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = { "app.duel.question-time=2s", "app.duel.reveal-time=300ms", "app.duel.countdown=200ms",
				"app.duel.reconnect-grace=1500ms", "app.duel.waiting-time=4s", "app.duel.create-per-hour=3",
				"app.duel.presence-ttl=3s" })
class DuelSocketTest extends DuelSocketSupport {

	// --- full game ------------------------------------------------------------------------------------------

	/**
	 * Given two members in one room, when both connect and answer all five questions, then both see the same questions
	 * in the same order, the reveal after each, a FINISHED state with the winner, and the result is stored in Postgres
	 * (public result endpoint, wins / losses in each member's stats). Only FREE questions are ever used.
	 */
	@Test
	void givenTwoMembers_whenFullDuel_thenWinnerAndStoredResult() throws Exception {
		AppUser host = existingUser();
		AppUser guest = existingUser();
		String code = createRoom(host);
		join(guest, code);
		Client h = connect(host, code);
		Client g = connect(guest, code);

		for (int q = 0; q < 5; q++) {
			int index = q;
			JsonNode hs = h.awaitState(r -> r.path("phase").asString().equals("QUESTION") && r.path("index").asInt() == index);
			JsonNode gs = g.awaitState(r -> r.path("phase").asString().equals("QUESTION") && r.path("index").asInt() == index);
			assertThat(hs.path("question").path("slug").asString()).startsWith(topic + "-free")
				.isEqualTo(gs.path("question").path("slug").asString());
			assertThat(hs.path("question").path("order")).isEqualTo(gs.path("question").path("order"));
			assertThat(hs.path("rounds").size()).isEqualTo(q); // nothing about this question yet

			h.answer(q, 0);
			assertThat(h.awaitAck(q)).isEqualTo("ACCEPTED");
			JsonNode afterOne = g.awaitState(r -> r.path("players").path(0).path("answered").asBoolean());
			assertThat(afterOne.path("rounds").size()).isEqualTo(q); // opponent answered: still no right option
			g.answer(q, 1);
			assertThat(g.awaitAck(q)).isEqualTo("ACCEPTED");
			JsonNode reveal = h.awaitState(r -> r.path("phase").asString().equals("REVEAL") && r.path("index").asInt() == index);
			assertThat(reveal.path("rounds").size()).isEqualTo(q + 1);
		}
		JsonNode end = h.awaitState(r -> r.path("phase").asString().equals("FINISHED"));
		assertThat(end.path("reason").asString()).isEqualTo("COMPLETED");
		assertThat(end.path("rounds").size()).isEqualTo(5);

		mvc.perform(get("/api/duels/" + code + "/result"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.reason").value("COMPLETED"))
			.andExpect(jsonPath("$.rounds.length()").value(5))
			.andExpect(jsonPath("$.players[0].alias").isString());
		assertThat(jdbc.queryForObject("select count(*) from quiz_duel_answer a join quiz_duel d on d.id = a.duel_id where d.code = ?",
				Integer.class, code)).isEqualTo(10);
		mvc.perform(get("/api/duels/me/stats").with(signedInAs(host))).andExpect(jsonPath("$.played").value(1));
	}

	/** Given a question was answered, when the same player answers again or answers after the timer, then refused. */
	@Test
	void givenAnswered_whenDuplicateOrLate_thenRejected() throws Exception {
		AppUser host = existingUser();
		AppUser guest = existingUser();
		String code = createRoom(host);
		join(guest, code);
		Client h = connect(host, code);
		connect(guest, code);
		h.awaitState(r -> r.path("phase").asString().equals("QUESTION"));
		h.answer(0, 0);
		assertThat(h.awaitAck(0)).isEqualTo("ACCEPTED");
		h.answer(0, 1);
		assertThat(h.awaitAck(0)).isEqualTo("DUPLICATE");
		// The guest never answers: after 2 s question 0 is revealed, then question 1 comes.
		h.awaitState(r -> r.path("phase").asString().equals("QUESTION") && r.path("index").asInt() == 1);
		h.answer(0, 2);
		assertThat(h.awaitAck(0)).isEqualTo("LATE");
	}

	/** Given a player drops mid-game, when they come back within the grace, then the game goes on; past it, forfeit. */
	@Test
	void givenDisconnect_whenReconnectWithinGrace_thenContinues_elseForfeit() throws Exception {
		AppUser host = existingUser();
		AppUser guest = existingUser();
		String code = createRoom(host);
		join(guest, code);
		Client h = connect(host, code);
		Client g = connect(guest, code);
		h.awaitState(r -> r.path("phase").asString().equals("QUESTION"));

		g.close();
		h.awaitState(r -> !r.path("players").path(1).path("connected").asBoolean());
		Client back = connect(guest, code);
		back.awaitState(r -> r.path("phase").asString().equals("QUESTION") || r.path("phase").asString().equals("REVEAL"));
		h.awaitState(r -> r.path("players").path(1).path("connected").asBoolean());

		back.close();
		JsonNode end = h.awaitState(r -> r.path("phase").asString().equals("FINISHED"));
		assertThat(end.path("reason").asString()).isEqualTo("FORFEIT");
		assertThat(end.path("winner").asInt()).isZero();
	}

	/** Given a room nobody joins, when the waiting time passes, then the host sees it cancelled as expired. */
	@Test
	void givenNobodyJoins_whenWaitingTimeOver_thenExpired() throws Exception {
		AppUser host = existingUser();
		Client h = connect(host, createRoom(host));
		JsonNode end = h.awaitState(r -> r.path("phase").asString().equals("CANCELLED"));
		assertThat(end.path("reason").asString()).isEqualTo("EXPIRED");
	}

	// --- access ---------------------------------------------------------------------------------------------

	@Test
	void givenGuestOrThirdMember_whenJoiningOrConnecting_thenRefused() throws Exception {
		AppUser host = existingUser();
		AppUser guest = existingUser();
		AppUser third = existingUser();
		String code = createRoom(host);
		join(guest, code);

		mvc.perform(post("/api/duels/" + code + "/join").with(signedInAs(third)).with(xsrf()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("room_full"));
		mvc.perform(post("/api/duels/" + code + "/join").with(xsrf())).andExpect(status().isUnauthorized());
		assertThatThrownBy(() -> connect(third, code)).hasMessageContaining("403");
		assertThatThrownBy(() -> connectAs(null, code, ORIGIN)).hasMessageContaining("401");
		assertThatThrownBy(() -> connectAs(cookie(host), code, "https://evil.example")).hasMessageContaining("403");

		// Guests see the room once the flag is launched to members (names and phase, never questions).
		mvc.perform(get("/api/duels/" + code)).andExpect(status().isOk()).andExpect(jsonPath("$.question").isEmpty());
		setFlag("quiz_duel", "OWNER");
		mvc.perform(get("/api/duels/" + code)).andExpect(status().isNotFound());
	}

	@Test
	void givenFlagForOwnerOnly_whenMemberCreates_thenNotFound() throws Exception {
		setFlag("quiz_duel", "OWNER");
		mvc.perform(post("/api/duels").with(signedInAs(existingUser())).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("feature_off"));
	}

	@Test
	void givenHourlyLimit_whenMoreRoomsOpened_thenTooManyRequests() throws Exception {
		AppUser host = existingUser();
		for (int i = 0; i < 3; i++) {
			createRoom(host);
		}
		mvc.perform(post("/api/duels").with(signedInAs(host)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"topic\":\"" + topic + "\"}")).andExpect(status().isTooManyRequests());
	}

	@Test
	void givenTopicWithTooFewFreeQuestions_whenCreated_thenConflict() throws Exception {
		String proOnly = "duel-pro-" + UUID.randomUUID().toString().substring(0, 6);
		for (int i = 0; i < 6; i++) {
			question(proOnly, "p" + i, "pro", 0);
		}
		mvc.perform(post("/api/duels").with(signedInAs(existingUser())).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"topic\":\"" + proOnly + "\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("no_questions"));
	}

	@Test
	void givenTwoMembersInQuickMatch_whenBothPoll_thenSameRoom() throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		mvc.perform(post("/api/duels/quick").with(signedInAs(a)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"level\":\"junior\"}")).andExpect(jsonPath("$.status").value("WAITING"));
		String matched = mvc.perform(post("/api/duels/quick").with(signedInAs(b)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"level\":\"junior\"}"))
			.andExpect(jsonPath("$.status").value("MATCHED"))
			.andReturn().getResponse().getContentAsString();
		String code = json.readTree(matched).path("code").asString();
		mvc.perform(post("/api/duels/quick").with(signedInAs(a)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"level\":\"junior\"}")).andExpect(jsonPath("$.code").value(code));
	}

}
