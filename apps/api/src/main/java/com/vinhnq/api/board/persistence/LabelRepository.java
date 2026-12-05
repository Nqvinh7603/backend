package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardViews.Label;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Board-level labels; callers have already checked (and locked) the board. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LabelRepository {

	private final JdbcClient jdbc;

	public int count(long boardId) {
		return jdbc.sql("select count(*) from card_label where board_id = :b").param("b", boardId).query(Integer.class).single();
	}

	public long insert(long boardId, String name, String color) {
		return jdbc.sql("insert into card_label (board_id, name, color) values (:b, :n, :c) returning id")
			.param("b", boardId)
			.param("n", name)
			.param("c", color)
			.query(Long.class)
			.single();
	}

	public List<Label> all(long boardId) {
		return jdbc.sql("select id, name, color from card_label where board_id = :b order by id")
			.param("b", boardId)
			.query(LabelRepository::label)
			.list();
	}

	public Optional<Label> find(long boardId, long labelId) {
		return jdbc.sql("select id, name, color from card_label where id = :id and board_id = :b")
			.param("id", labelId)
			.param("b", boardId)
			.query(LabelRepository::label)
			.optional();
	}

	public void update(long labelId, String name, String color) {
		jdbc.sql("update card_label set name = :n, color = :c where id = :id")
			.param("n", name)
			.param("c", color)
			.param("id", labelId)
			.update();
	}

	public void delete(long labelId) {
		jdbc.sql("delete from card_label where id = :id").param("id", labelId).update();
	}

	private static Label label(ResultSet rs, int row) throws SQLException {
		return new Label(rs.getLong("id"), rs.getString("name"), rs.getString("color"));
	}

}
