package com.vinhnq.api.leveltest.persistence;

import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.TestLevel;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** level_test_attempt and its drawn questions level_test_item (V46). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestRepository {

	private static final String ATTEMPT_COLUMNS = """
			id, public_id, user_id, lang, total, started_at, finished_at, seconds, correct, score, level, claimed_at,
			shared_at""";

	private final JdbcClient jdbc;

	private final NamedParameterJdbcTemplate batch;

	/** Attempts started from this address hash since {@code since} (index level_test_attempt_ip_ix). */
	public int countStartedSince(String ipHash, Instant since) {
		return jdbc.sql("select count(*) from level_test_attempt where ip_hash = :ip and started_at > :since")
			.param("ip", ipHash)
			.param("since", Timestamp.from(since))
			.query(Integer.class)
			.single();
	}

	public long insert(String publicId, String tokenHash, Long userId, String lang, String ipHash, List<Drawn> items,
			Instant now) {
		long id = jdbc.sql("""
				insert into level_test_attempt (public_id, token_hash, user_id, lang, ip_hash, total, started_at)
				values (:publicId, :tokenHash, :userId, :lang, :ip, :total, :now) returning id""")
			.param("publicId", publicId)
			.param("tokenHash", tokenHash)
			.param("userId", userId)
			.param("lang", lang)
			.param("ip", ipHash)
			.param("total", items.size())
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.single();
		MapSqlParameterSource[] rows = new MapSqlParameterSource[items.size()];
		for (int i = 0; i < items.size(); i++) {
			Drawn d = items.get(i);
			rows[i] = new MapSqlParameterSource().addValue("id", id)
				.addValue("position", i)
				.addValue("slug", d.slug())
				.addValue("topic", d.topic())
				.addValue("area", d.area().key())
				.addValue("level", d.level())
				.addValue("answer", d.answer());
		}
		batch.batchUpdate("""
				insert into level_test_item (attempt_id, position, slug, topic, area, level, answer)
				values (:id, :position, :slug, :topic, :area, :level, :answer)""", rows);
		return id;
	}

	public Optional<Attempt> findByToken(String tokenHash) {
		return find("token_hash = :key", tokenHash);
	}

	public Optional<Attempt> findByPublicId(String publicId) {
		return find("public_id = :key", publicId);
	}

	public Optional<Attempt> findById(long id) {
		return find("id = :key", id);
	}

	/** The member's newest attempt (keyset index level_test_attempt_user_ix). */
	public Optional<Attempt> latestOfUser(long userId) {
		return jdbc.sql("select id from level_test_attempt where user_id = :userId order by id desc limit 1")
			.param("userId", userId)
			.query(Long.class)
			.optional()
			.flatMap(this::findById);
	}

	/** Stores the picks and grade; false when the attempt was finished meanwhile (the first finish wins). */
	public boolean finish(long id, List<Item> graded, int seconds, int correct, int score, TestLevel level,
			Instant now) {
		int updated = jdbc.sql("""
				update level_test_attempt set finished_at = :now, seconds = :seconds, correct = :correct, score = :score,
				    level = :level
				where id = :id and finished_at is null""")
			.param("now", Timestamp.from(now))
			.param("seconds", seconds)
			.param("correct", correct)
			.param("score", score)
			.param("level", level.key())
			.param("id", id)
			.update();
		if (updated == 0) {
			return false;
		}
		MapSqlParameterSource[] rows = graded.stream()
			.map(item -> new MapSqlParameterSource().addValue("id", id)
				.addValue("position", item.position())
				.addValue("pick", item.pick())
				.addValue("correct", item.correct()))
			.toArray(MapSqlParameterSource[]::new);
		batch.batchUpdate("""
				update level_test_item set pick = cast(:pick as smallint), correct = :correct
				where attempt_id = :id and position = :position""", rows);
		return true;
	}

	/** Gives an unclaimed guest attempt to the member; false when it already belongs to someone. */
	public boolean claim(long id, long userId, Instant now) {
		return jdbc.sql("update level_test_attempt set user_id = :userId, claimed_at = :now where id = :id and user_id is null")
			.param("userId", userId)
			.param("now", Timestamp.from(now))
			.param("id", id)
			.update() == 1;
	}

	/** First share only; false when it was shared before. */
	public boolean markShared(long id, Instant now) {
		return jdbc.sql("update level_test_attempt set shared_at = :now where id = :id and shared_at is null")
			.param("now", Timestamp.from(now))
			.param("id", id)
			.update() == 1;
	}

	/** Deletes up to {@code limit} unclaimed guest attempts started before {@code before}, oldest first. */
	public int purgeGuests(Instant before, int limit) {
		return jdbc.sql("""
				delete from level_test_attempt where id in (
				    select id from level_test_attempt where user_id is null and started_at < :before
				    order by started_at, id limit :limit)""")
			.param("before", Timestamp.from(before))
			.param("limit", limit)
			.update();
	}

	private Optional<Attempt> find(String where, Object key) {
		return jdbc.sql("select " + ATTEMPT_COLUMNS + " from level_test_attempt where " + where)
			.param("key", key)
			.query((rs, n) -> attempt(rs, List.of()))
			.optional()
			.map(a -> new Attempt(a.id(), a.publicId(), a.userId(), a.lang(), a.total(), a.startedAt(), a.finishedAt(),
					a.seconds(), a.correct(), a.score(), a.level(), a.claimedAt(), a.sharedAt(), items(a.id())));
	}

	private List<Item> items(long attemptId) {
		return jdbc.sql("""
				select position, slug, topic, area, level, answer, pick, correct from level_test_item
				where attempt_id = :id order by position""")
			.param("id", attemptId)
			.query((rs, n) -> new Item(rs.getInt("position"), rs.getString("slug"), rs.getString("topic"),
					LevelTestArea.fromKey(rs.getString("area")).orElse(LevelTestArea.JAVA), rs.getString("level"),
					rs.getInt("answer"), rs.getObject("pick", Integer.class), rs.getObject("correct", Boolean.class)))
			.list();
	}

	private static Attempt attempt(ResultSet rs, List<Item> items) throws SQLException {
		return new Attempt(rs.getLong("id"), rs.getString("public_id"), rs.getObject("user_id", Long.class),
				rs.getString("lang"), rs.getInt("total"), instant(rs, "started_at"), instant(rs, "finished_at"),
				rs.getObject("seconds", Integer.class), rs.getObject("correct", Integer.class),
				rs.getObject("score", Integer.class), TestLevel.fromKey(rs.getString("level")).orElse(null),
				instant(rs, "claimed_at"), instant(rs, "shared_at"), items);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
