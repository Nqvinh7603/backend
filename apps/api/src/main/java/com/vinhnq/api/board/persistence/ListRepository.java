package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardViews.ListView;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Lists of a board; callers have already checked (and locked) the board. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ListRepository {

	private final JdbcClient jdbc;

	public int count(long boardId) {
		return jdbc.sql("select count(*) from board_list where board_id = :b").param("b", boardId).query(Integer.class).single();
	}

	public long insert(long boardId, String title, double position) {
		return jdbc.sql("insert into board_list (board_id, title, position) values (:b, :t, :p) returning id")
			.param("b", boardId)
			.param("t", title)
			.param("p", position)
			.query(Long.class)
			.single();
	}

	public List<ListView> all(long boardId) {
		return jdbc.sql("select id, title, archived from board_list where board_id = :b order by position, id")
			.param("b", boardId)
			.query(ListRepository::view)
			.list();
	}

	public Optional<ListView> find(long boardId, long listId) {
		return jdbc.sql("select id, title, archived from board_list where id = :id and board_id = :b")
			.param("id", listId)
			.param("b", boardId)
			.query(ListRepository::view)
			.optional();
	}

	public void update(long listId, String title, boolean archived) {
		jdbc.sql("update board_list set title = :t, archived = :a where id = :id")
			.param("t", title)
			.param("a", archived)
			.param("id", listId)
			.update();
	}

	public void setPosition(long listId, double position) {
		jdbc.sql("update board_list set position = :p where id = :id").param("p", position).param("id", listId).update();
	}

	public void delete(long listId) {
		jdbc.sql("delete from board_list where id = :id").param("id", listId).update();
	}

	private static ListView view(ResultSet rs, int row) throws SQLException {
		return new ListView(rs.getLong("id"), rs.getString("title"), rs.getBoolean("archived"));
	}

}
