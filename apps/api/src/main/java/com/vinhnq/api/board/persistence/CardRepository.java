package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.CardSummary;
import com.vinhnq.api.board.domain.BoardViews.DueCard;
import com.vinhnq.api.board.domain.BoardViews.SearchHit;
import java.sql.Array;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Cards of a board; callers have already checked (and locked) the board, and pass its id with every card id. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CardRepository {

	/** A card row with its list title, for the dialog and for applying partial updates. */
	public record CardRow(long id, long boardId, long listId, String listTitle, String title, String description,
			String cover, LocalDate startDate, LocalDate dueDate, boolean done, boolean archived, Instant createdAt,
			Instant updatedAt) {
	}

	/** Sort orders of "Sort list by…"; the SQL fragments are constants. */
	public enum SortBy {

		DUE("due_date nulls last, position"), CREATED("created_at, id"), NAME("lower(title), id");

		private final String orderBy;

		SortBy(String orderBy) {
			this.orderBy = orderBy;
		}

	}

	private final JdbcClient jdbc;

	public int count(long boardId) {
		return jdbc.sql("select count(*) from card where board_id = :b").param("b", boardId).query(Integer.class).single();
	}

	public long insert(long boardId, long listId, String title, String description, String cover, LocalDate due,
			double position) {
		return jdbc.sql("""
				insert into card (board_id, list_id, title, description, cover, due_date, position)
				values (:b, :l, :t, :d, :c, :due, :p) returning id
				""")
			.param("b", boardId)
			.param("l", listId)
			.param("t", title)
			.param("d", description)
			.param("c", cover)
			.param("due", due == null ? null : Date.valueOf(due))
			.param("p", position)
			.query(Long.class)
			.single();
	}

	/** A copy of {@code source} (description, cover, dates, done) under a new title and place. */
	public long insertCopy(CardRow source, long boardId, long listId, String title, double position) {
		return jdbc.sql("""
				insert into card (board_id, list_id, title, description, cover, start_date, due_date, done, position)
				select :b, :l, :t, description, cover, start_date, due_date, done, :p from card where id = :src
				returning id
				""")
			.param("b", boardId)
			.param("l", listId)
			.param("t", title)
			.param("p", position)
			.param("src", source.id())
			.query(Long.class)
			.single();
	}

	/** Open cards of a list as rows, in order (copying a list or a board). */
	public List<CardRow> openRows(long boardId, long listId) {
		return jdbc.sql("""
				select c.id, c.board_id, c.list_id, l.title as list_title, c.title, c.description, c.cover, c.start_date,
				       c.due_date, c.done, c.archived, c.created_at, c.updated_at
				from card c join board_list l on l.id = c.list_id
				where c.list_id = :l and c.board_id = :b and not c.archived
				order by c.position, c.id
				""").param("l", listId).param("b", boardId).query(CardRepository::row).list();
	}

	/**
	 * Every card front of a board in one statement: checklist and comment counts come from grouped scans of the
	 * card's rows (indexed by card_id), label ids from the link's primary key.
	 */
	public List<CardSummary> summaries(long boardId) {
		return jdbc.sql("""
				select c.id, c.list_id, c.title, c.cover, c.start_date, c.due_date, c.done, c.archived,
				       c.description <> '' as has_description, c.created_at,
				       coalesce(ci.done, 0) as check_done, coalesce(ci.total, 0) as check_total, coalesce(cm.n, 0) as comments,
				       array(select label_id from card_label_link where card_id = c.id order by label_id) as label_ids
				from card c
				left join (select i.card_id, count(*) filter (where i.done) as done, count(*) as total
				           from checklist_item i join card x on x.id = i.card_id where x.board_id = :b group by i.card_id) ci
				       on ci.card_id = c.id
				left join (select m.card_id, count(*) as n
				           from card_comment m join card x on x.id = m.card_id where x.board_id = :b group by m.card_id) cm
				       on cm.card_id = c.id
				where c.board_id = :b
				order by c.position, c.id
				""").param("b", boardId).query(CardRepository::summary).list();
	}

	public Optional<CardRow> find(long boardId, long cardId) {
		return jdbc.sql("""
				select c.id, c.board_id, c.list_id, l.title as list_title, c.title, c.description, c.cover, c.start_date,
				       c.due_date, c.done, c.archived, c.created_at, c.updated_at
				from card c join board_list l on l.id = c.list_id
				where c.id = :id and c.board_id = :b
				""").param("id", cardId).param("b", boardId).query(CardRepository::row).optional();
	}

	public void update(CardRow card) {
		jdbc.sql("""
				update card set title = :t, description = :d, cover = :c, start_date = :s, due_date = :due, done = :done,
				       archived = :a, updated_at = now()
				where id = :id
				""")
			.param("t", card.title())
			.param("d", card.description())
			.param("c", card.cover())
			.param("s", card.startDate() == null ? null : Date.valueOf(card.startDate()))
			.param("due", card.dueDate() == null ? null : Date.valueOf(card.dueDate()))
			.param("done", card.done())
			.param("a", card.archived())
			.param("id", card.id())
			.update();
	}

	public void move(long cardId, long boardId, long listId, double position) {
		jdbc.sql("update card set board_id = :b, list_id = :l, position = :p, updated_at = now() where id = :id")
			.param("b", boardId)
			.param("l", listId)
			.param("p", position)
			.param("id", cardId)
			.update();
	}

	public void delete(long cardId) {
		jdbc.sql("delete from card where id = :id").param("id", cardId).update();
	}

	/** Open card ids of a list, in order. */
	public List<Long> openIds(long listId) {
		return jdbc.sql("select id from card where list_id = :l and not archived order by position, id")
			.param("l", listId)
			.query(Long.class)
			.list();
	}

	/** "Move all cards": appended to {@code toList} after {@code base}, keeping their order. Returns how many. */
	public int moveAll(long fromList, long toList, double base) {
		return jdbc.sql("""
				update card c set list_id = :to, position = :base + r.rn * 1024, updated_at = now()
				from (select id, row_number() over (order by position, id) rn from card where list_id = :from and not archived) r
				where c.id = r.id
				""").param("to", toList).param("base", base).param("from", fromList).update();
	}

	public int archiveAll(long listId) {
		return jdbc.sql("update card set archived = true, updated_at = now() where list_id = :l and not archived")
			.param("l", listId)
			.update();
	}

	public void sort(long listId, SortBy by) {
		jdbc.sql("update card c set position = r.rn * 1024 from (select id, row_number() over (order by " + by.orderBy
				+ ") rn from card where list_id = :l) r where c.id = r.id")
			.param("l", listId)
			.update();
	}

	public List<Long> labelIds(long cardId) {
		return jdbc.sql("select label_id from card_label_link where card_id = :c order by label_id")
			.param("c", cardId)
			.query(Long.class)
			.list();
	}

	/** Replaces the card's labels; ids were checked to belong to the card's board. */
	public void setLabels(long cardId, Collection<Long> labelIds) {
		jdbc.sql("delete from card_label_link where card_id = :c").param("c", cardId).update();
		if (!labelIds.isEmpty()) {
			jdbc.sql("insert into card_label_link (card_id, label_id) select :c, id from card_label where id in (:ids)")
				.param("c", cardId)
				.param("ids", List.copyOf(labelIds))
				.update();
		}
	}

	/**
	 * Cards of the member's boards whose title or description contains {@code needle} (case-insensitive), most
	 * recently changed first. At most 20 boards × 1000 cards per member, reached through board_user_position_idx.
	 */
	public List<SearchHit> search(long userId, String needle) {
		String pattern = "%" + needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
		return jdbc.sql("""
				select c.id, b.id as board_id, b.title as board_title, b.color as board_color, l.id as list_id,
				       l.title as list_title, c.title, (c.archived or l.archived or b.archived) as archived
				from board b
				join card c on c.board_id = b.id
				join board_list l on l.id = c.list_id
				where b.user_id = :u and (c.title ilike :q or c.description ilike :q)
				order by c.updated_at desc, c.id desc
				limit :n
				""")
			.param("u", userId)
			.param("q", pattern)
			.param("n", BoardLimits.SEARCH_RESULTS)
			.query((rs, row) -> new SearchHit(rs.getLong("id"), rs.getLong("board_id"), rs.getString("board_title"),
					rs.getString("board_color"), rs.getLong("list_id"), rs.getString("list_title"), rs.getString("title"),
					rs.getBoolean("archived")))
			.list();
	}

	/**
	 * Open cards (not done, not archived, list and board not archived) of the member's boards due on or before today
	 * + {@code days}, overdue ones included, earliest first. Same reach as {@link #search}: ≤ 20 boards × 1000 cards.
	 */
	public List<DueCard> due(long userId, int days, int limit) {
		return jdbc.sql("""
				select c.id, b.id as board_id, b.title as board_title, b.color as board_color, c.title, c.due_date
				from board b
				join card c on c.board_id = b.id
				join board_list l on l.id = c.list_id
				where b.user_id = :u and not b.archived and not l.archived and not c.archived and not c.done
				  and c.due_date <= %s + :days
				order by c.due_date, c.id
				limit :n
				""".formatted(BoardRepository.TODAY))
			.param("u", userId)
			.param("days", days)
			.param("n", limit)
			.query((rs, row) -> new DueCard(rs.getLong("id"), rs.getLong("board_id"), rs.getString("board_title"),
					rs.getString("board_color"), rs.getString("title"), date(rs, "due_date")))
			.list();
	}

	static LocalDate date(ResultSet rs, String column) throws SQLException {
		Date value = rs.getDate(column);
		return value == null ? null : value.toLocalDate();
	}

	private static CardSummary summary(ResultSet rs, int row) throws SQLException {
		Array array = rs.getArray("label_ids");
		List<Long> labels = new ArrayList<>();
		if (array != null) {
			Arrays.stream((Object[]) array.getArray()).map(v -> ((Number) v).longValue()).forEach(labels::add);
		}
		return new CardSummary(rs.getLong("id"), rs.getLong("list_id"), rs.getString("title"), rs.getString("cover"),
				date(rs, "start_date"), date(rs, "due_date"), rs.getBoolean("done"), rs.getBoolean("archived"),
				rs.getBoolean("has_description"), rs.getInt("check_done"), rs.getInt("check_total"), rs.getInt("comments"),
				labels, BoardRepository.instant(rs, "created_at"));
	}

	private static CardRow row(ResultSet rs, int row) throws SQLException {
		return new CardRow(rs.getLong("id"), rs.getLong("board_id"), rs.getLong("list_id"), rs.getString("list_title"),
				rs.getString("title"), rs.getString("description"), rs.getString("cover"), date(rs, "start_date"),
				date(rs, "due_date"), rs.getBoolean("done"), rs.getBoolean("archived"),
				BoardRepository.instant(rs, "created_at"), BoardRepository.instant(rs, "updated_at"));
	}

}
