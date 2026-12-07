package com.vinhnq.api.board.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * "My boards" overview: per-board card stats on GET /api/me/boards and the "Due soon" strip on GET
 * /api/me/boards/due. Counted cards are those the board shows (card and list not archived); "done" is the card's done
 * flag; "today" is the Asia/Ho_Chi_Minh calendar day.
 */
class BoardOverviewTest extends IntegrationTestSupport {

	static final String BOARDS = "/api/me/boards";

	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));

	@Autowired
	JsonMapper json;

	private ResultActions send(AppUser user, MockHttpServletRequestBuilder request, Object body) throws Exception {
		request.with(signedInAs(user)).with(xsrf());
		if (body != null) {
			request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
		}
		return mvc.perform(request);
	}

	private JsonNode read(ResultActions result) throws Exception {
		return json.readTree(result.andReturn().getResponse().getContentAsString());
	}

	private long board(AppUser user, String title) throws Exception {
		return read(send(user, post(BOARDS), Map.of("title", title)).andExpect(status().isCreated())).get("id").asLong();
	}

	private long list(AppUser user, long board, String title) throws Exception {
		return read(send(user, post(BOARDS + "/" + board + "/lists"), Map.of("title", title))
			.andExpect(status().isCreated())).get("id").asLong();
	}

	/** A card with an optional due date (days from today), done flag and archived flag. */
	private long card(AppUser user, long board, long list, String title, Integer dueIn, boolean done, boolean archived)
			throws Exception {
		long id = read(send(user, post(BOARDS + "/" + board + "/cards"), Map.of("listId", list, "title", title))
			.andExpect(status().isCreated())).get("id").asLong();
		Map<String, Object> patch = new HashMap<>();
		if (dueIn != null) {
			patch.put("dueDate", TODAY.plusDays(dueIn).toString());
		}
		if (done) {
			patch.put("done", true);
		}
		if (archived) {
			patch.put("archived", true);
		}
		if (!patch.isEmpty()) {
			send(user, patch(BOARDS + "/" + board + "/cards/" + id), patch).andExpect(status().isOk());
		}
		return id;
	}

	private JsonNode summary(AppUser user, long board) throws Exception {
		for (JsonNode node : read(send(user, get(BOARDS), null).andExpect(status().isOk()))) {
			if (node.get("id").asLong() == board) {
				return node;
			}
		}
		throw new AssertionError("board " + board + " not listed");
	}

	private List<String> due(AppUser user, String query) throws Exception {
		List<String> titles = new ArrayList<>();
		for (JsonNode node : read(send(user, get(BOARDS + "/due" + query), null).andExpect(status().isOk()))) {
			titles.add(node.get("title").asText());
		}
		return titles;
	}

	@Test
	void givenMixedCards_whenListingBoards_thenCountsSkipArchived_doneIsTheFlag_overdueAndNextDueSplitAtToday()
			throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Mixed");
		long todo = list(a, board, "Todo");
		long gone = list(a, board, "Old");
		card(a, board, todo, "overdue 2", -2, false, false);
		card(a, board, todo, "overdue 1", -1, false, false);
		card(a, board, todo, "done but late", -5, true, false);
		card(a, board, todo, "due in 3", 3, false, false);
		card(a, board, todo, "due today", 0, false, false);
		card(a, board, todo, "no due", null, false, false);
		card(a, board, todo, "archived late", -3, false, true);
		card(a, board, gone, "in archived list", -4, false, false);
		send(a, patch(BOARDS + "/" + board + "/lists/" + gone), Map.of("archived", true)).andExpect(status().isOk());

		JsonNode s = summary(a, board);
		assertThat(s.get("cardCount").asInt()).isEqualTo(6);
		assertThat(s.get("doneCount").asInt()).isEqualTo(1);
		assertThat(s.get("overdueCount").asInt()).isEqualTo(2);
		assertThat(s.get("nextDue").asText()).isEqualTo(TODAY.toString());

		// The board page carries the same stats in its header summary.
		JsonNode detail = read(send(a, get(BOARDS + "/" + board), null).andExpect(status().isOk()));
		assertThat(detail.get("board").get("cardCount").asInt()).isEqualTo(6);
	}

	@Test
	void givenEmptyOrAllDoneBoards_whenListing_thenZeroCountsAndNoNextDue() throws Exception {
		AppUser a = existingUser();
		long empty = board(a, "Empty");
		long finished = board(a, "Finished");
		long list = list(a, finished, "Todo");
		card(a, finished, list, "done", 2, true, false);

		JsonNode e = summary(a, empty);
		assertThat(e.get("cardCount").asInt()).isZero();
		assertThat(e.get("doneCount").asInt()).isZero();
		assertThat(e.get("overdueCount").asInt()).isZero();
		assertThat(e.get("nextDue").isNull()).isTrue();

		JsonNode f = summary(a, finished);
		assertThat(f.get("cardCount").asInt()).isEqualTo(1);
		assertThat(f.get("doneCount").asInt()).isEqualTo(1);
		assertThat(f.get("nextDue").isNull()).isTrue();
	}

	@Test
	void givenCardsAcrossBoards_whenAskingDue_thenOpenCardsWithinWindowOrOverdue_earliestFirst_onlyMine()
			throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		long one = board(a, "One");
		long l1 = list(a, one, "Todo");
		long two = board(a, "Two");
		long l2 = list(a, two, "Todo");
		long closed = board(a, "Closed");
		long l3 = list(a, closed, "Todo");
		card(a, one, l1, "late 3", -3, false, false);
		card(a, two, l2, "in 2", 2, false, false);
		card(a, one, l1, "today", 0, false, false);
		card(a, two, l2, "in 7", 7, false, false);
		card(a, one, l1, "in 8", 8, false, false);
		card(a, one, l1, "done in 1", 1, true, false);
		card(a, two, l2, "archived in 1", 1, false, true);
		card(a, one, l1, "no due", null, false, false);
		card(a, closed, l3, "on closed board", 1, false, false);
		send(a, patch(BOARDS + "/" + closed), Map.of("archived", true)).andExpect(status().isOk());
		long other = board(b, "B's");
		card(b, other, list(b, other, "Todo"), "B's card", 1, false, false);

		assertThat(due(a, "?days=7&limit=20")).containsExactly("late 3", "today", "in 2", "in 7");
		assertThat(due(a, "")).containsExactly("late 3", "today", "in 2", "in 7");
		assertThat(due(a, "?days=0")).containsExactly("late 3", "today");
		assertThat(due(a, "?days=7&limit=2")).containsExactly("late 3", "today");
		assertThat(due(b, "")).containsExactly("B's card");

		JsonNode first = read(send(a, get(BOARDS + "/due?limit=1"), null).andExpect(status().isOk())).get(0);
		assertThat(first.get("boardId").asLong()).isEqualTo(one);
		assertThat(first.get("boardTitle").asText()).isEqualTo("One");
		assertThat(first.get("dueDate").asText()).isEqualTo(TODAY.minusDays(3).toString());
	}

	@Test
	void givenOutOfRangeParams_whenAskingDue_thenClampedToBounds() throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Many");
		long list = list(a, board, "Todo");
		for (int i = 0; i < 22; i++) {
			card(a, board, list, "c" + i, 1, false, false);
		}
		card(a, board, list, "far", 40, false, false);

		assertThat(due(a, "?limit=1000")).hasSize(20);
		assertThat(due(a, "?limit=0")).hasSize(1);
		assertThat(due(a, "?limit=-5")).hasSize(1);
		assertThat(due(a, "?days=1000&limit=20")).doesNotContain("far");
		assertThat(due(a, "?days=-3&limit=20")).isEmpty();
	}

	@Test
	void givenNoSession_whenAskingDue_thenRejected() throws Exception {
		int code = mvc.perform(get(BOARDS + "/due")).andReturn().getResponse().getStatus();
		assertThat(code).isIn(401, 403);
	}

}
