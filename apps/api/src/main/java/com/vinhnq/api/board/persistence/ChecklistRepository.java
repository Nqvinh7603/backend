package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardViews.Checklist;
import com.vinhnq.api.board.domain.BoardViews.ChecklistItem;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Checklists of a card and their items; callers have already checked the card belongs to the locked board. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ChecklistRepository {

	public record ChecklistRow(long id, String title, boolean hideDone) {
	}

	public record ItemRow(long id, long checklistId, String text, boolean done) {
	}

	private final JdbcClient jdbc;

	public int countChecklists(long cardId) {
		return jdbc.sql("select count(*) from checklist where card_id = :c").param("c", cardId).query(Integer.class).single();
	}

	public int countItems(long cardId) {
		return jdbc.sql("select count(*) from checklist_item where card_id = :c").param("c", cardId).query(Integer.class).single();
	}

	public long insertChecklist(long cardId, String title, double position) {
		return jdbc.sql("insert into checklist (card_id, title, position) values (:c, :t, :p) returning id")
			.param("c", cardId)
			.param("t", title)
			.param("p", position)
			.query(Long.class)
			.single();
	}

	public Optional<ChecklistRow> findChecklist(long cardId, long checklistId) {
		return jdbc.sql("select id, title, hide_done from checklist where id = :id and card_id = :c")
			.param("id", checklistId)
			.param("c", cardId)
			.query((rs, row) -> new ChecklistRow(rs.getLong("id"), rs.getString("title"), rs.getBoolean("hide_done")))
			.optional();
	}

	public void updateChecklist(long checklistId, String title, boolean hideDone) {
		jdbc.sql("update checklist set title = :t, hide_done = :h where id = :id")
			.param("t", title)
			.param("h", hideDone)
			.param("id", checklistId)
			.update();
	}

	public void deleteChecklist(long checklistId) {
		jdbc.sql("delete from checklist where id = :id").param("id", checklistId).update();
	}

	public long insertItem(long checklistId, long cardId, String text, boolean done, double position) {
		return jdbc.sql("""
				insert into checklist_item (checklist_id, card_id, text, done, position) values (:l, :c, :t, :d, :p) returning id
				""")
			.param("l", checklistId)
			.param("c", cardId)
			.param("t", text)
			.param("d", done)
			.param("p", position)
			.query(Long.class)
			.single();
	}

	public Optional<ItemRow> findItem(long cardId, long itemId) {
		return jdbc.sql("select id, checklist_id, text, done from checklist_item where id = :id and card_id = :c")
			.param("id", itemId)
			.param("c", cardId)
			.query((rs, row) -> new ItemRow(rs.getLong("id"), rs.getLong("checklist_id"), rs.getString("text"),
					rs.getBoolean("done")))
			.optional();
	}

	public void updateItem(long itemId, String text, boolean done) {
		jdbc.sql("update checklist_item set text = :t, done = :d where id = :id")
			.param("t", text)
			.param("d", done)
			.param("id", itemId)
			.update();
	}

	public void moveItem(long itemId, long checklistId, double position) {
		jdbc.sql("update checklist_item set checklist_id = :l, position = :p where id = :id")
			.param("l", checklistId)
			.param("p", position)
			.param("id", itemId)
			.update();
	}

	public void deleteItem(long itemId) {
		jdbc.sql("delete from checklist_item where id = :id").param("id", itemId).update();
	}

	/** All checklists of a card with their items, in two indexed reads. */
	public List<Checklist> checklists(long cardId) {
		Map<Long, ChecklistRow> lists = new LinkedHashMap<>();
		jdbc.sql("select id, title, hide_done from checklist where card_id = :c order by position, id")
			.param("c", cardId)
			.query((rs, row) -> new ChecklistRow(rs.getLong("id"), rs.getString("title"), rs.getBoolean("hide_done")))
			.list()
			.forEach(row -> lists.put(row.id(), row));
		Map<Long, List<ChecklistItem>> items = new LinkedHashMap<>();
		jdbc.sql("select id, checklist_id, text, done from checklist_item where card_id = :c order by position, id")
			.param("c", cardId)
			.query((rs, row) -> new ItemRow(rs.getLong("id"), rs.getLong("checklist_id"), rs.getString("text"),
					rs.getBoolean("done")))
			.list()
			.forEach(item -> items.computeIfAbsent(item.checklistId(), k -> new ArrayList<>())
				.add(new ChecklistItem(item.id(), item.text(), item.done())));
		return lists.values()
			.stream()
			.map(row -> new Checklist(row.id(), row.title(), row.hideDone(), items.getOrDefault(row.id(), List.of())))
			.toList();
	}

}
