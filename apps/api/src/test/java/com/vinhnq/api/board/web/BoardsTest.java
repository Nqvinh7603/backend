package com.vinhnq.api.board.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Given members with private boards, When they use /api/me/boards, Then each sees and changes only their own boards
 * (others' ids are a 404), ranks keep the order the member dragged, caps and field rules answer with Problem JSON.
 */
class BoardsTest extends IntegrationTestSupport {

	static final String BOARDS = "/api/me/boards";

	@Autowired
	JsonMapper json;

	private ResultActions send(AppUser user, MockHttpServletRequestBuilder request, Object body) throws Exception {
		request.with(signedInAs(user)).with(xsrf());
		if (body != null) {
			request.contentType(MediaType.APPLICATION_JSON).content(body instanceof String s ? s : json.writeValueAsString(body));
		}
		return mvc.perform(request);
	}

	private JsonNode read(ResultActions result) throws Exception {
		return json.readTree(result.andReturn().getResponse().getContentAsString());
	}

	private long board(AppUser user, String title) throws Exception {
		return read(send(user, post(BOARDS), java.util.Map.of("title", title)).andExpect(status().isCreated())).get("id").asLong();
	}

	private long list(AppUser user, long board, String title) throws Exception {
		return read(send(user, post(BOARDS + "/" + board + "/lists"), java.util.Map.of("title", title))
			.andExpect(status().isCreated())).get("id").asLong();
	}

	private long card(AppUser user, long board, long list, String title) throws Exception {
		return read(send(user, post(BOARDS + "/" + board + "/cards"), java.util.Map.of("listId", list, "title", title))
			.andExpect(status().isCreated())).get("id").asLong();
	}

	private JsonNode load(AppUser user, long board) throws Exception {
		return read(send(user, get(BOARDS + "/" + board), null).andExpect(status().isOk()));
	}

	/** Titles of the open cards of a list, in board order. */
	private List<String> titles(AppUser user, long board, long list) throws Exception {
		List<String> result = new ArrayList<>();
		for (JsonNode card : load(user, board).get("cards")) {
			if (card.get("listId").asLong() == list && !card.get("archived").asBoolean()) {
				result.add(card.get("title").asText());
			}
		}
		return result;
	}

	@Test
	void givenBoardOfA_whenBReadsOrWritesIt_thenEvery404_andAStillHasIt() throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		long board = board(a, "A's plan");
		long list = list(a, board, "Todo");
		long card = card(a, board, list, "secret");
		long label = read(send(a, post(BOARDS + "/" + board + "/labels"), java.util.Map.of("name", "x", "color", "red"))).get("id").asLong();
		long checklist = read(send(a, post(BOARDS + "/" + board + "/cards/" + card + "/checklists"), java.util.Map.of("title", "c")))
			.get("checklists").get(0).get("id").asLong();

		String b0 = BOARDS + "/" + board;
		send(b, get(b0), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.error").value("not_found"));
		send(b, patch(b0), java.util.Map.of("title", "mine")).andExpect(status().isNotFound());
		send(b, delete(b0), null).andExpect(status().isNotFound());
		send(b, post(b0 + "/copy"), java.util.Map.of("title", "steal")).andExpect(status().isNotFound());
		send(b, post(b0 + "/lists"), java.util.Map.of("title", "x")).andExpect(status().isNotFound());
		send(b, patch(b0 + "/lists/" + list), java.util.Map.of("title", "x")).andExpect(status().isNotFound());
		send(b, get(b0 + "/cards/" + card), null).andExpect(status().isNotFound());
		send(b, patch(b0 + "/cards/" + card), java.util.Map.of("title", "x")).andExpect(status().isNotFound());
		send(b, delete(b0 + "/cards/" + card), null).andExpect(status().isNotFound());
		send(b, patch(b0 + "/labels/" + label), java.util.Map.of("name", "x")).andExpect(status().isNotFound());
		send(b, post(b0 + "/cards/" + card + "/checklists/" + checklist + "/items"), java.util.Map.of("text", "x"))
			.andExpect(status().isNotFound());
		send(b, post(b0 + "/cards/" + card + "/comments"), java.util.Map.of("body", "x")).andExpect(status().isNotFound());
		send(b, post(BOARDS + "/import"), java.util.Map.of("boardId", board, "lists", List.of())).andExpect(status().isNotFound());

		// B's own board cannot reach A's card or list through B's board id either.
		long bBoard = board(b, "B");
		send(b, get(BOARDS + "/" + bBoard + "/cards/" + card), null).andExpect(status().isNotFound());
		send(b, post(BOARDS + "/" + bBoard + "/cards"), java.util.Map.of("listId", list, "title", "x")).andExpect(status().isNotFound());
		// … nor move A's card into B's board, nor B's card into A's board.
		long bList = list(b, bBoard, "B list");
		long bCard = card(b, bBoard, bList, "b card");
		send(b, post(BOARDS + "/" + bBoard + "/cards/" + bCard + "/move"), java.util.Map.of("boardId", board, "listId", list, "index", 0))
			.andExpect(status().isNotFound());

		send(b, get(BOARDS), null).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].title").value("B"));
		send(b, get(BOARDS + "/search?q=secret"), null).andExpect(jsonPath("$.length()").value(0));
		assertThat(titles(a, board, list)).containsExactly("secret");
	}

	@Test
	void givenIdeBearerOrNoSession_thenBoardsAreUnreachable() throws Exception {
		mvc.perform(get(BOARDS)).andExpect(status().isUnauthorized());
		mvc.perform(get(BOARDS).header("Authorization", "Bearer sr_" + "A".repeat(43))).andExpect(status().isUnauthorized());
		AppUser a = existingUser();
		mvc.perform(post(BOARDS).with(signedInAs(a)).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\"}"))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenCards_whenMovedWithinAndAcrossLists_thenOrderIsWhatWasDragged_andActivityRecordsTheMove() throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Order");
		long todo = list(a, board, "Todo");
		long done = list(a, board, "Done");
		long c1 = card(a, board, todo, "one");
		card(a, board, todo, "two");
		long c3 = card(a, board, todo, "three");

		send(a, post(BOARDS + "/" + board + "/cards/" + c3 + "/move"), java.util.Map.of("listId", todo, "index", 0)).andExpect(status().isOk());
		assertThat(titles(a, board, todo)).containsExactly("three", "one", "two");
		send(a, post(BOARDS + "/" + board + "/cards/" + c3 + "/move"), java.util.Map.of("listId", todo, "index", 99)).andExpect(status().isOk());
		assertThat(titles(a, board, todo)).containsExactly("one", "two", "three");
		send(a, post(BOARDS + "/" + board + "/cards/" + c3 + "/move"), java.util.Map.of("listId", todo, "index", 1)).andExpect(status().isOk());
		assertThat(titles(a, board, todo)).containsExactly("one", "three", "two");

		JsonNode moved = read(send(a, post(BOARDS + "/" + board + "/cards/" + c1 + "/move"), java.util.Map.of("listId", done, "index", 0))
			.andExpect(status().isOk()));
		assertThat(moved.get("listTitle").asText()).isEqualTo("Done");
		assertThat(moved.get("activity").get(0).get("kind").asText()).isEqualTo("moved");
		assertThat(moved.get("activity").get(0).get("payload").get("from").asText()).isEqualTo("Todo");
		assertThat(titles(a, board, todo)).containsExactly("three", "two");
		assertThat(titles(a, board, done)).containsExactly("one");

		// A new card at the top, then lists reordered.
		send(a, post(BOARDS + "/" + board + "/cards"), java.util.Map.of("listId", todo, "title", "top", "index", 0)).andExpect(status().isCreated());
		assertThat(titles(a, board, todo)).containsExactly("top", "three", "two");
		send(a, post(BOARDS + "/" + board + "/lists/" + done + "/move"), java.util.Map.of("index", 0)).andExpect(status().isNoContent());
		JsonNode lists = load(a, board).get("lists");
		assertThat(lists.get(0).get("title").asText()).isEqualTo("Done");
	}

	@Test
	void givenManyMovesIntoTheSameGap_thenTheListIsRenumbered_andOrderSurvives() throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Gap");
		long list = list(a, board, "L");
		card(a, board, list, "first");
		card(a, board, list, "last");
		List<String> expected = new ArrayList<>(List.of("first", "last"));
		// Each new card goes right after "first": the gap halves every time until it renumbers.
		for (int i = 0; i < 60; i++) {
			long id = card(a, board, list, "n" + i);
			send(a, post(BOARDS + "/" + board + "/cards/" + id + "/move"), java.util.Map.of("listId", list, "index", 1))
				.andExpect(status().isOk());
			expected.add(1, "n" + i);
		}
		assertThat(titles(a, board, list)).containsExactlyElementsOf(expected);
		Double min = jdbc.queryForObject("""
				select min(position - lag) from (select position, lag(position) over (order by position) lag from card where list_id = ?) t
				""", Double.class, list);
		assertThat(min).isGreaterThan(0);
	}

	@Test
	void givenCaps_whenExceeded_then409LimitReached() throws Exception {
		AppUser a = existingUser();
		for (int i = 0; i < 20; i++) {
			board(a, "b" + i);
		}
		send(a, post(BOARDS), java.util.Map.of("title", "21st")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("limit_reached"));

		AppUser c = existingUser();
		long board = board(c, "lists");
		for (int i = 0; i < 30; i++) {
			list(c, board, "l" + i);
		}
		send(c, post(BOARDS + "/" + board + "/lists"), java.util.Map.of("title", "31st")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("limit_reached"));

		long list = jdbc.queryForObject("select min(id) from board_list where board_id = ?", Long.class, board);
		jdbc.update("""
				insert into card (board_id, list_id, title, position) select ?, ?, 'bulk ' || g, g from generate_series(1, 1000) g
				""", board, list);
		send(c, post(BOARDS + "/" + board + "/cards"), java.util.Map.of("listId", list, "title", "1001st"))
			.andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("limit_reached"));

		long card = jdbc.queryForObject("select min(id) from card where board_id = ?", Long.class, board);
		JsonNode withList = read(send(c, post(BOARDS + "/" + board + "/cards/" + card + "/checklists"), java.util.Map.of("title", "c")));
		long checklist = withList.get("checklists").get(0).get("id").asLong();
		jdbc.update("""
				insert into checklist_item (checklist_id, card_id, text, position) select ?, ?, 'i' || g, g from generate_series(1, 50) g
				""", checklist, card);
		send(c, post(BOARDS + "/" + board + "/cards/" + card + "/checklists/" + checklist + "/items"), java.util.Map.of("text", "51st"))
			.andExpect(status().isConflict());
	}

	@Test
	void givenBadFields_then400InvalidInput() throws Exception {
		AppUser a = existingUser();
		send(a, post(BOARDS), java.util.Map.of("title", "  ")).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("invalid_input"));
		send(a, post(BOARDS), java.util.Map.of("title", "x".repeat(101))).andExpect(status().isBadRequest());
		send(a, post(BOARDS), java.util.Map.of("title", "x", "color", "neon")).andExpect(status().isBadRequest());
		send(a, post(BOARDS), java.util.Map.of("title", "x", "template", "kanban-pro")).andExpect(status().isBadRequest());
		long board = board(a, "ok");
		long list = list(a, board, "L");
		long card = card(a, board, list, "c");
		String c = BOARDS + "/" + board + "/cards/" + card;
		send(a, patch(c), java.util.Map.of("description", "x".repeat(10_001))).andExpect(status().isBadRequest());
		send(a, patch(c), java.util.Map.of("dueDate", "tomorrow")).andExpect(status().isBadRequest());
		send(a, patch(c), java.util.Map.of("cover", "neon")).andExpect(status().isBadRequest());
		send(a, patch(c), java.util.Map.of("labelIds", List.of(999_999_999))).andExpect(status().isNotFound());
		send(a, post(c + "/move"), java.util.Map.of("listId", list, "index", -1)).andExpect(status().isBadRequest());
		send(a, post(BOARDS + "/" + board + "/labels"), java.util.Map.of("name", "x", "color", "gold")).andExpect(status().isBadRequest());
		send(a, get(BOARDS + "/search?q=a"), null).andExpect(status().isBadRequest());
		send(a, post(BOARDS + "/" + board + "/lists/" + list + "/sort"), java.util.Map.of("by", "random")).andExpect(status().isBadRequest());
	}

	@Test
	void givenCardEdits_thenDetailHasEverything_andTheFrontHasTheBadges() throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Edit");
		long list = list(a, board, "L");
		long card = card(a, board, list, "c");
		long label = read(send(a, post(BOARDS + "/" + board + "/labels"), java.util.Map.of("name", "Java", "color", "orange"))).get("id").asLong();
		String c = BOARDS + "/" + board + "/cards/" + card;
		send(a, patch(c), java.util.Map.of("description", "**hi**", "dueDate", "2026-12-31", "startDate", "2026-12-01", "cover", "green",
				"labelIds", List.of(label))).andExpect(status().isOk())
			.andExpect(jsonPath("$.dueDate").value("2026-12-31"))
			.andExpect(jsonPath("$.labelIds[0]").value(label))
			.andExpect(jsonPath("$.activity[0].kind").value("due"));
		long checklist = read(send(a, post(c + "/checklists"), java.util.Map.of("title", "Steps"))).get("checklists").get(0).get("id").asLong();
		send(a, post(c + "/checklists/" + checklist + "/items"), java.util.Map.of("text", "a"));
		JsonNode two = read(send(a, post(c + "/checklists/" + checklist + "/items"), java.util.Map.of("text", "b")));
		long b = two.get("checklists").get(0).get("items").get(1).get("id").asLong();
		send(a, patch(c + "/items/" + b), java.util.Map.of("done", true)).andExpect(jsonPath("$.activity[0].kind").value("item_done"));
		send(a, post(c + "/items/" + b + "/move"), java.util.Map.of("index", 0))
			.andExpect(jsonPath("$.checklists[0].items[0].text").value("b"));
		send(a, post(c + "/comments"), java.util.Map.of("body", "note")).andExpect(jsonPath("$.comments[0].body").value("note"));

		JsonNode front = load(a, board).get("cards").get(0);
		assertThat(front.get("hasDescription").asBoolean()).isTrue();
		assertThat(front.get("checkDone").asInt()).isEqualTo(1);
		assertThat(front.get("checkTotal").asInt()).isEqualTo(2);
		assertThat(front.get("comments").asInt()).isEqualTo(1);
		assertThat(front.get("cover").asText()).isEqualTo("green");
		assertThat(front.get("labelIds").get(0).asLong()).isEqualTo(label);

		send(a, patch(c), java.util.Map.of("dueDate", "", "cover", "")).andExpect(jsonPath("$.dueDate").isEmpty())
			.andExpect(jsonPath("$.cover").isEmpty());
		send(a, delete(BOARDS + "/" + board + "/labels/" + label), null).andExpect(status().isNoContent());
		send(a, get(c), null).andExpect(jsonPath("$.labelIds.length()").value(0));
	}

	@Test
	void givenStudyTemplate_thenListsCardsAndLabelsAreSeeded_inTheMembersLanguage() throws Exception {
		AppUser a = existingUser();
		long vi = read(send(a, post(BOARDS), java.util.Map.of("title", "6 tuần", "template", "study-6w"))).get("id").asLong();
		JsonNode board = load(a, vi);
		List<String> lists = new ArrayList<>();
		board.get("lists").forEach(l -> lists.add(l.get("title").asText()));
		assertThat(lists).containsExactly("Tuần này", "Hôm nay", "Đang làm", "Xong");
		List<String> labels = new ArrayList<>();
		board.get("labels").forEach(l -> labels.add(l.get("name").asText()));
		assertThat(labels).containsExactly("Java", "Spring", "SQL", "System", "PV");
		assertThat(board.get("cards").size()).isEqualTo(5);
		assertThat(board.get("cards").get(0).get("labelIds").size()).isEqualTo(1);
		assertThat(board.get("cards").get(0).get("checkTotal").asInt()).isPositive();

		long en = read(send(a, post(BOARDS), java.util.Map.of("title", "6 weeks", "template", "study-6w", "locale", "en"))).get("id").asLong();
		assertThat(load(a, en).get("lists").get(0).get("title").asText()).isEqualTo("This week");
	}

	@Test
	void givenBoardDeleted_thenEverythingUnderItIsGone() throws Exception {
		AppUser a = existingUser();
		long board = read(send(a, post(BOARDS), java.util.Map.of("title", "tmp", "template", "study-6w"))).get("id").asLong();
		long card = jdbc.queryForObject("select min(id) from card where board_id = ?", Long.class, board);
		send(a, post(BOARDS + "/" + board + "/cards/" + card + "/comments"), java.util.Map.of("body", "n"));
		send(a, delete(BOARDS + "/" + board), null).andExpect(status().isNoContent());
		for (String sql : List.of("select count(*) from board_list where board_id = " + board,
				"select count(*) from card where board_id = " + board, "select count(*) from card_label where board_id = " + board,
				"select count(*) from checklist_item where card_id = " + card, "select count(*) from card_comment where card_id = " + card,
				"select count(*) from card_activity where card_id = " + card)) {
			assertThat(jdbc.queryForObject(sql, Integer.class)).as(sql).isZero();
		}
		send(a, get(BOARDS + "/" + board), null).andExpect(status().isNotFound());
	}

	@Test
	void givenImportJson_thenANewBoardWithListsCardsLabelsAndChecklists_andBadFilesChangeNothing() throws Exception {
		AppUser a = existingUser();
		String file = """
				{"title":"Imported","lists":[{"title":"Backlog","cards":[
				  {"title":"Read JVM","desc":"GC","labels":["Java","java"],"due":"2026-12-20","checklist":[{"t":"G1","done":true},{"t":"ZGC"}]},
				  {"title":"Plain"}]},{"title":"Empty"}]}
				""";
		long board = read(send(a, post(BOARDS + "/import"), file).andExpect(status().isCreated())).get("id").asLong();
		JsonNode loaded = load(a, board);
		assertThat(loaded.get("lists").size()).isEqualTo(2);
		assertThat(loaded.get("labels").size()).isEqualTo(1);
		JsonNode first = loaded.get("cards").get(0);
		assertThat(first.get("dueDate").asText()).isEqualTo("2026-12-20");
		assertThat(first.get("checkDone").asInt()).isEqualTo(1);
		assertThat(first.get("checkTotal").asInt()).isEqualTo(2);

		int before = jdbc.queryForObject("select count(*) from board where user_id = ?", Integer.class, a.id());
		send(a, post(BOARDS + "/import"), "{\"title\":\"Bad\",\"lists\":[{\"title\":\"L\",\"cards\":[{\"title\":\"x\",\"due\":\"soon\"}]}]}")
			.andExpect(status().isBadRequest());
		send(a, post(BOARDS + "/import"), "{\"boardId\":" + board + ",\"lists\":[{\"title\":\"\"}]}").andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select count(*) from board where user_id = ?", Integer.class, a.id())).isEqualTo(before);
		assertThat(load(a, board).get("lists").size()).isEqualTo(2);

		mvc.perform(post(BOARDS + "/import").with(signedInAs(a)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"title\":\"big\",\"x\":\"" + "a".repeat(1024 * 1024) + "\"}"))
			.andExpect(status().isPayloadTooLarge())
			.andExpect(jsonPath("$.error").value("payload_too_large"));
	}

	@Test
	void givenCopyAndCrossBoardMove_thenLabelsFollowByName_andSearchFindsCardsOnAllMyBoards() throws Exception {
		AppUser a = existingUser();
		long src = read(send(a, post(BOARDS), java.util.Map.of("title", "Src", "template", "study-6w"))).get("id").asLong();
		JsonNode copy = read(send(a, post(BOARDS + "/" + src + "/copy"), java.util.Map.of("title", "Copy")).andExpect(status().isCreated()));
		JsonNode copied = load(a, copy.get("id").asLong());
		assertThat(copied.get("cards").size()).isEqualTo(5);
		assertThat(copied.get("labels").size()).isEqualTo(5);

		long target = board(a, "Target");
		long targetList = list(a, target, "Inbox");
		JsonNode srcBoard = load(a, src);
		long card = srcBoard.get("cards").get(0).get("id").asLong();
		JsonNode moved = read(send(a, post(BOARDS + "/" + src + "/cards/" + card + "/move"),
				java.util.Map.of("boardId", target, "listId", targetList, "index", 0)).andExpect(status().isOk()));
		assertThat(moved.get("boardId").asLong()).isEqualTo(target);
		assertThat(moved.get("labelIds").size()).isEqualTo(1);
		assertThat(load(a, target).get("labels").get(0).get("name").asText()).isEqualTo("Java");
		assertThat(moved.get("activity").get(0).get("kind").asText()).isEqualTo("moved_board");

		JsonNode cardCopy = read(send(a, post(BOARDS + "/" + target + "/cards/" + card + "/copy"),
				java.util.Map.of("listId", targetList, "index", 1, "title", "Again", "keepLabels", false, "keepChecklists", true))
			.andExpect(status().isCreated()));
		assertThat(cardCopy.get("labelIds").size()).isZero();
		assertThat(cardCopy.get("checklists").size()).isEqualTo(1);

		send(a, get(BOARDS + "/search?q=java core"), null).andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(2));
	}

	@Test
	void givenListActions_thenMoveAllArchiveAllSortAndCopyWork() throws Exception {
		AppUser a = existingUser();
		long board = board(a, "Lists");
		long from = list(a, board, "From");
		long to = list(a, board, "To");
		card(a, board, from, "b");
		card(a, board, from, "a");
		send(a, post(BOARDS + "/" + board + "/lists/" + from + "/sort"), java.util.Map.of("by", "name")).andExpect(status().isOk());
		assertThat(titles(a, board, from)).containsExactly("a", "b");
		send(a, post(BOARDS + "/" + board + "/lists/" + from + "/copy"), java.util.Map.of("title", "From 2")).andExpect(status().isOk())
			.andExpect(jsonPath("$.lists[1].title").value("From 2"))
			.andExpect(jsonPath("$.cards.length()").value(4));
		send(a, post(BOARDS + "/" + board + "/lists/" + from + "/move-cards"), java.util.Map.of("toListId", to)).andExpect(status().isOk());
		assertThat(titles(a, board, to)).containsExactly("a", "b");
		send(a, post(BOARDS + "/" + board + "/lists/" + to + "/archive-cards"), null).andExpect(status().isOk());
		assertThat(titles(a, board, to)).isEmpty();
		send(a, patch(BOARDS + "/" + board + "/lists/" + to), java.util.Map.of("archived", true)).andExpect(jsonPath("$.archived").value(true));
		send(a, delete(BOARDS + "/" + board + "/lists/" + to), null).andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select count(*) from card where list_id = ?", Integer.class, to)).isZero();
	}

	@Test
	void givenBoardsHome_thenStarRecentAndOrderAreKept() throws Exception {
		AppUser a = existingUser();
		long one = board(a, "one");
		long two = board(a, "two");
		send(a, patch(BOARDS + "/" + two), java.util.Map.of("starred", true, "color", "green")).andExpect(jsonPath("$.starred").value(true))
			.andExpect(jsonPath("$.color").value("green"));
		send(a, post(BOARDS + "/" + two + "/move"), java.util.Map.of("index", 0)).andExpect(status().isNoContent());
		load(a, one);
		send(a, get(BOARDS), null).andExpect(jsonPath("$[0].title").value("two"))
			.andExpect(jsonPath("$[1].lastOpenedAt").isNotEmpty())
			.andExpect(jsonPath("$[0].lastOpenedAt").isEmpty());
	}

}
