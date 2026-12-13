package com.vinhnq.api.resultshare.persistence;

import com.vinhnq.api.resultshare.domain.ResultShare;
import com.vinhnq.api.resultshare.domain.ResultShare.AiGrade;
import com.vinhnq.api.resultshare.domain.ResultShare.Kind;
import com.vinhnq.api.resultshare.domain.ResultShare.LevelResult;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/** result_share (V77, tombstones V79). The payload column is the AiGrade or LevelResult record as JSON. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ResultShareRepository {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final String COLUMNS = "id, kind, lang, display_name, created_at, payload::text as payload";

	private final JdbcClient jdbc;

	/** The page this member already made for this result with the same name choice, if any. */
	public Optional<ResultShare> findExisting(long userId, Kind kind, String sourceRef, boolean showName) {
		return jdbc.sql("select " + COLUMNS + """
				 from result_share where user_id = :u and kind = :k and source_ref = :r and show_name = :n
				 and deleted_at is null
				""")
			.param("u", userId)
			.param("k", kind.name())
			.param("r", sourceRef)
			.param("n", showName)
			.query(ResultShareRepository::map)
			.optional();
	}

	/** A live card (deleted ones are not returned). */
	public Optional<ResultShare> find(String id) {
		return jdbc.sql("select " + COLUMNS + " from result_share where id = :id and deleted_at is null")
			.param("id", id)
			.query(ResultShareRepository::map)
			.optional();
	}

	/** The card existed and its owner deleted it. */
	public boolean isDeleted(String id) {
		return jdbc.sql("select count(*) from result_share where id = :id and deleted_at is not null")
			.param("id", id)
			.query(Integer.class)
			.single() > 0;
	}

	/** Whether this member made this live card. */
	public boolean isOwner(String id, long userId) {
		return jdbc.sql("select count(*) from result_share where id = :id and user_id = :u and deleted_at is null")
			.param("id", id)
			.param("u", userId)
			.query(Integer.class)
			.single() > 0;
	}

	/**
	 * Tombstones the member's own live card and wipes what it showed.
	 * @return false when there is no such live card of this member
	 */
	public boolean delete(String id, long userId, Instant at) {
		return jdbc.sql("""
				update result_share set deleted_at = :at, payload = '{}'::jsonb, display_name = null
				where id = :id and user_id = :u and deleted_at is null
				""")
			.param("at", Timestamp.from(at))
			.param("id", id)
			.param("u", userId)
			.update() == 1;
	}

	public int countSince(long userId, Instant since) {
		return jdbc.sql("select count(*) from result_share where user_id = :u and created_at > :since")
			.param("u", userId)
			.param("since", Timestamp.from(since))
			.query(Integer.class)
			.single();
	}

	/** @return false when the same (member, result, name choice) row was inserted concurrently */
	public boolean insert(ResultShare share, long userId, String sourceRef, boolean showName) {
		Object payload = share.kind() == Kind.AI_GRADE ? share.aiGrade() : share.levelTest();
		return jdbc.sql("""
				insert into result_share (id, user_id, kind, source_ref, show_name, display_name, lang, payload, created_at)
				values (:id, :u, :k, :r, :n, :name, :lang, cast(:p as jsonb), :at)
				on conflict (user_id, kind, source_ref, show_name) where deleted_at is null do nothing
				""")
			.param("id", share.id())
			.param("u", userId)
			.param("k", share.kind().name())
			.param("r", sourceRef)
			.param("n", showName)
			.param("name", share.displayName())
			.param("lang", share.lang())
			.param("p", JSON.writeValueAsString(payload))
			.param("at", Timestamp.from(share.createdAt()))
			.update() == 1;
	}

	private static ResultShare map(ResultSet rs, int row) throws SQLException {
		Kind kind = Kind.valueOf(rs.getString("kind"));
		String payload = rs.getString("payload");
		return new ResultShare(rs.getString("id"), kind, rs.getString("lang"), rs.getString("display_name"),
				rs.getTimestamp("created_at").toInstant(),
				kind == Kind.AI_GRADE ? JSON.readValue(payload, AiGrade.class) : null,
				kind == Kind.LEVEL_TEST ? JSON.readValue(payload, LevelResult.class) : null);
	}

}
