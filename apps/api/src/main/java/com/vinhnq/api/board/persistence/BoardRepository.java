package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardViews.BoardSummary;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Boards of a member. Every read and write carries {@code user_id}, so another member's id is simply "not found". */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BoardRepository {

	/** The member's calendar day (the site's audience is in Vietnam; other modules count days the same way). */
	static final String TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";

	/**
	 * Board columns plus per-board card stats in one pass: the lateral subquery reads the board's cards through
	 * card_board_idx (≤ 1000 per board, ≤ 20 boards per member), so "my boards" stays one query with no N+1.
	 */
	private static final String SELECT = """
			select b.id, b.title, b.color, b.starred, b.archived, b.last_opened_at, b.created_at,
			       s.card_count, s.done_count, s.next_due, s.overdue_count
			from board b
			left join lateral (
			    select count(*) as card_count,
			           count(*) filter (where c.done) as done_count,
			           min(c.due_date) filter (where not c.done and c.due_date >= %1$s) as next_due,
			           count(*) filter (where not c.done and c.due_date < %1$s) as overdue_count
			    from card c join board_list l on l.id = c.list_id
			    where c.board_id = b.id and not c.archived and not l.archived
			) s on true
			""".formatted(TODAY);

	private final JdbcClient jdbc;

	/** Serialises board creation of one member (row lock on the user) so the cap cannot be raced. */
	public void lockUser(long userId) {
		jdbc.sql("select id from app_user where id = :u for update").param("u", userId).query(Long.class).optional();
	}

	public int count(long userId) {
		return jdbc.sql("select count(*) from board where user_id = :u").param("u", userId).query(Integer.class).single();
	}

	public long insert(long userId, String title, String color, double position) {
		return jdbc.sql("insert into board (user_id, title, color, position) values (:u, :t, :c, :p) returning id")
			.param("u", userId)
			.param("t", title)
			.param("c", color)
			.param("p", position)
			.query(Long.class)
			.single();
	}

	public List<BoardSummary> all(long userId) {
		return jdbc.sql(SELECT + "where b.user_id = :u order by b.position, b.id")
			.param("u", userId)
			.query(BoardRepository::summary)
			.list();
	}

	public Optional<BoardSummary> find(long userId, long id) {
		return jdbc.sql(SELECT + "where b.id = :id and b.user_id = :u")
			.param("id", id)
			.param("u", userId)
			.query(BoardRepository::summary)
			.optional();
	}

	/**
	 * Locks the member's board for the rest of the transaction: every write to a board, its lists, cards, labels or
	 * checklists goes through here first, which both checks ownership and serialises rank and cap computations.
	 */
	public boolean lockOwned(long userId, long id) {
		return jdbc.sql("select id from board where id = :id and user_id = :u for update")
			.param("id", id)
			.param("u", userId)
			.query(Long.class)
			.optional()
			.isPresent();
	}

	public void update(long id, String title, String color, boolean starred, boolean archived) {
		jdbc.sql("""
				update board set title = :t, color = :c, starred = :s, archived = :a, updated_at = now() where id = :id
				""").param("t", title).param("c", color).param("s", starred).param("a", archived).param("id", id).update();
	}

	public void setPosition(long id, double position) {
		jdbc.sql("update board set position = :p where id = :id").param("p", position).param("id", id).update();
	}

	public void delete(long id) {
		jdbc.sql("delete from board where id = :id").param("id", id).update();
	}

	/** "Recent boards": one write per minute at most, however often the board is reloaded. */
	public void touchOpened(long id) {
		jdbc.sql("""
				update board set last_opened_at = now()
				where id = :id and (last_opened_at is null or last_opened_at < now() - interval '1 minute')
				""").param("id", id).update();
	}

	static Instant instant(ResultSet rs, String column) throws SQLException {
		var value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	private static BoardSummary summary(ResultSet rs, int row) throws SQLException {
		return new BoardSummary(rs.getLong("id"), rs.getString("title"), rs.getString("color"), rs.getBoolean("starred"),
				rs.getBoolean("archived"), instant(rs, "last_opened_at"), instant(rs, "created_at"), rs.getInt("card_count"),
				rs.getInt("done_count"), CardRepository.date(rs, "next_due"), rs.getInt("overdue_count"));
	}

}
