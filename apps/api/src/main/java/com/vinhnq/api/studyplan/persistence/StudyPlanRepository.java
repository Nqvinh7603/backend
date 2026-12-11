package com.vinhnq.api.studyplan.persistence;

import com.vinhnq.api.studyplan.domain.StudyPlan;
import com.vinhnq.api.studyplan.domain.StudyPlan.Item;
import com.vinhnq.api.studyplan.domain.StudyPlan.Kind;
import com.vinhnq.api.studyplan.domain.TargetLevel;
import java.sql.Array;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** study_plan and study_plan_item (V59): one plan per member, at most 30 days of items. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class StudyPlanRepository {

	private final JdbcClient jdbc;

	private final NamedParameterJdbcTemplate batch;

	public Optional<StudyPlan> findByUser(long userId) {
		return jdbc.sql("""
				select id, user_id, interview_date, start_date, target_level, focus_topics, weak_topics, updated_at
				from study_plan where user_id = :userId""")
			.param("userId", userId)
			.query((rs, n) -> plan(rs, List.of()))
			.optional()
			.map(plan -> new StudyPlan(plan.id(), plan.userId(), plan.interviewDate(), plan.startDate(), plan.level(),
					plan.focusTopics(), plan.weakTopics(), plan.updatedAt(), items(plan.id())));
	}

	/** Stores the member's plan in place of the old one (items included) and returns it with ids. */
	public StudyPlan replace(StudyPlan plan, Instant now) {
		jdbc.sql("delete from study_plan where user_id = :userId").param("userId", plan.userId()).update();
		long id = jdbc.sql("""
				insert into study_plan (user_id, interview_date, start_date, target_level, focus_topics, weak_topics,
				    created_at, updated_at)
				values (:userId, :interviewDate, :startDate, :level, cast(:focus as text[]), cast(:weak as text[]), :now, :now)
				returning id""")
			.param("userId", plan.userId())
			.param("interviewDate", Date.valueOf(plan.interviewDate()))
			.param("startDate", Date.valueOf(plan.startDate()))
			.param("level", plan.level().key())
			.param("focus", array(plan.focusTopics()))
			.param("weak", array(plan.weakTopics()))
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.single();
		MapSqlParameterSource[] rows = plan.items()
			.stream()
			.map(item -> new MapSqlParameterSource().addValue("planId", id)
				.addValue("day", item.day())
				.addValue("position", item.position())
				.addValue("kind", item.kind().key())
				.addValue("topic", item.topic())
				.addValue("ref", item.ref())
				.addValue("doneAt", item.doneAt() == null ? null : Timestamp.from(item.doneAt())))
			.toArray(MapSqlParameterSource[]::new);
		batch.batchUpdate("""
				insert into study_plan_item (plan_id, day, position, kind, topic, ref, done_at)
				values (:planId, :day, :position, :kind, :topic, :ref, :doneAt)""", rows);
		return findByUser(plan.userId()).orElseThrow();
	}

	/** Ticks (or unticks) one item of the member's own plan; false when no such item is theirs. */
	public boolean markDone(long userId, long itemId, Instant doneAt) {
		return jdbc.sql("""
				update study_plan_item i set done_at = :doneAt
				from study_plan p
				where i.id = :itemId and p.id = i.plan_id and p.user_id = :userId""")
			.param("doneAt", doneAt == null ? null : Timestamp.from(doneAt))
			.param("itemId", itemId)
			.param("userId", userId)
			.update() == 1;
	}

	public boolean delete(long userId) {
		return jdbc.sql("delete from study_plan where user_id = :userId").param("userId", userId).update() == 1;
	}

	private List<Item> items(long planId) {
		return jdbc.sql("""
				select id, day, position, kind, topic, ref, done_at from study_plan_item
				where plan_id = :planId order by day, position""")
			.param("planId", planId)
			.query((rs, n) -> new Item(rs.getLong("id"), rs.getInt("day"), rs.getInt("position"),
					Kind.fromKey(rs.getString("kind")), rs.getString("topic"), rs.getString("ref"), instant(rs, "done_at")))
			.list();
	}

	private static StudyPlan plan(ResultSet rs, List<Item> items) throws SQLException {
		return new StudyPlan(rs.getLong("id"), rs.getLong("user_id"), rs.getDate("interview_date").toLocalDate(),
				rs.getDate("start_date").toLocalDate(), TargetLevel.parse(rs.getString("target_level")),
				strings(rs.getArray("focus_topics")), strings(rs.getArray("weak_topics")), instant(rs, "updated_at"),
				items);
	}

	/** Topics are validated slugs ([a-z0-9-]), so a Postgres array literal needs no quoting. */
	private static String array(List<String> values) {
		return "{" + String.join(",", values) + "}";
	}

	private static List<String> strings(Array array) throws SQLException {
		return array == null ? List.of() : Arrays.stream((Object[]) array.getArray()).map(Object::toString).toList();
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
