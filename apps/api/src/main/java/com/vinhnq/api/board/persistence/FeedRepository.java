package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.Activity;
import com.vinhnq.api.board.domain.BoardViews.Comment;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** A card's comments (the owner's notes) and activity log. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class FeedRepository {

	private static final TypeReference<Map<String, String>> PAYLOAD = new TypeReference<>() {
	};

	private final JdbcClient jdbc;

	private final JsonMapper json;

	public int countComments(long cardId) {
		return jdbc.sql("select count(*) from card_comment where card_id = :c").param("c", cardId).query(Integer.class).single();
	}

	public void insertComment(long cardId, String body) {
		jdbc.sql("insert into card_comment (card_id, body) values (:c, :b)").param("c", cardId).param("b", body).update();
	}

	public boolean updateComment(long cardId, long commentId, String body) {
		return jdbc.sql("update card_comment set body = :b, updated_at = now() where id = :id and card_id = :c")
			.param("b", body)
			.param("id", commentId)
			.param("c", cardId)
			.update() == 1;
	}

	public boolean deleteComment(long cardId, long commentId) {
		return jdbc.sql("delete from card_comment where id = :id and card_id = :c")
			.param("id", commentId)
			.param("c", cardId)
			.update() == 1;
	}

	/** Newest first. */
	public List<Comment> comments(long cardId) {
		return jdbc.sql("select id, body, created_at, updated_at from card_comment where card_id = :c order by id desc")
			.param("c", cardId)
			.query((rs, row) -> new Comment(rs.getLong("id"), rs.getString("body"), BoardRepository.instant(rs, "created_at"),
					BoardRepository.instant(rs, "updated_at")))
			.list();
	}

	/** Copies comments of one card onto another (copy card, "keep comments"). */
	public void copyComments(long fromCard, long toCard) {
		jdbc.sql("""
				insert into card_comment (card_id, body, created_at, updated_at)
				select :to, body, created_at, updated_at from card_comment where card_id = :from order by id
				""").param("to", toCard).param("from", fromCard).update();
	}

	/** Logs an event and keeps only the newest {@link BoardLimits#ACTIVITY_KEPT} rows of the card. */
	public void log(long cardId, String kind, Map<String, String> payload) {
		jdbc.sql("insert into card_activity (card_id, kind, payload) values (:c, :k, cast(:p as jsonb))")
			.param("c", cardId)
			.param("k", kind)
			.param("p", json.writeValueAsString(payload))
			.update();
		jdbc.sql("""
				delete from card_activity where card_id = :c and id <= (
				    select id from card_activity where card_id = :c order by id desc offset :keep limit 1)
				""").param("c", cardId).param("keep", BoardLimits.ACTIVITY_KEPT).update();
	}

	/** Newest first, at most {@link BoardLimits#ACTIVITY_SHOWN}. */
	public List<Activity> activity(long cardId) {
		return jdbc.sql("""
				select id, kind, payload::text as payload, created_at from card_activity where card_id = :c
				order by id desc limit :n
				""").param("c", cardId).param("n", BoardLimits.ACTIVITY_SHOWN).query(this::toActivity).list();
	}

	public Optional<Integer> activityCount(long cardId) {
		return jdbc.sql("select count(*) from card_activity where card_id = :c").param("c", cardId).query(Integer.class).optional();
	}

	private Activity toActivity(ResultSet rs, int row) throws SQLException {
		return new Activity(rs.getLong("id"), rs.getString("kind"), json.readValue(rs.getString("payload"), PAYLOAD),
				BoardRepository.instant(rs, "created_at"));
	}

}
