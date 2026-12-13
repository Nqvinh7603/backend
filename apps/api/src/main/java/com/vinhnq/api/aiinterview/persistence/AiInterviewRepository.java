package com.vinhnq.api.aiinterview.persistence;

import com.vinhnq.api.aiinterview.domain.AiSession;
import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.aiinterview.domain.Grade;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** ai_interview_session and ai_interview_item (V67). Every read is scoped to the owner's user id. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AiInterviewRepository {

	private final JdbcClient jdbc;

	public long createSession(UUID publicId, long userId, String lang, String level, String topic, AiTier tier,
			Instant now) {
		return jdbc.sql("""
				insert into ai_interview_session (public_id, user_id, lang, level, topic, tier, created_at)
				values (:p, :u, :lang, :level, :topic, :tier, :now) returning id
				""")
			.param("p", publicId)
			.param("u", userId)
			.param("lang", lang)
			.param("level", level)
			.param("topic", topic)
			.param("tier", tier.name())
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.single();
	}

	public void addItem(long sessionId, int position, String slug, String topic, String title) {
		jdbc.sql("""
				insert into ai_interview_item (session_id, position, slug, topic, title)
				values (:s, :p, :slug, :topic, :title)
				""")
			.param("s", sessionId)
			.param("p", position)
			.param("slug", slug)
			.param("topic", topic)
			.param("title", title)
			.update();
	}

	/** The member's newest one-question session of {@code slug} in {@code lang} still waiting for its answer. */
	public Optional<UUID> openSingle(long userId, String slug, String lang) {
		return jdbc.sql("""
				select s.public_id from ai_interview_session s join ai_interview_item i on i.session_id = s.id
				where s.user_id = :u and s.lang = :lang and s.deleted_at is null and s.finished_at is null
				  and i.slug = :slug and i.answer is null
				  and not exists (select 1 from ai_interview_item o where o.session_id = s.id and o.position <> i.position)
				order by s.id desc limit 1
				""")
			.param("u", userId)
			.param("lang", lang)
			.param("slug", slug)
			.query(UUID.class)
			.optional();
	}

	public Optional<AiSession> find(long userId, UUID publicId) {
		return jdbc
			.sql("select * from ai_interview_session where public_id = :p and user_id = :u and deleted_at is null")
			.param("p", publicId)
			.param("u", userId)
			.query((rs, n) -> session(rs, List.of()))
			.optional()
			.map(s -> new AiSession(s.id(), s.publicId(), s.userId(), s.lang(), s.level(), s.topic(), s.tier(),
					s.createdAt(), s.finishedAt(), items(s.id())));
	}

	/** The member's sessions, newest first (without items). */
	public List<AiSession> history(long userId, int limit) {
		return jdbc
			.sql("select * from ai_interview_session where user_id = :u and deleted_at is null order by id desc limit :l")
			.param("u", userId)
			.param("l", limit)
			.query((rs, n) -> session(rs, List.of()))
			.list();
	}

	/** Graded answers per session of {@code sessionIds} (for history rows): id → [answered, score sum]. */
	public java.util.Map<Long, int[]> scores(List<Long> sessionIds) {
		java.util.Map<Long, int[]> result = new java.util.HashMap<>();
		if (sessionIds.isEmpty()) {
			return result;
		}
		jdbc.sql("""
				select session_id, count(*) as total, count(score) as answered, coalesce(sum(score), 0) as points
				from ai_interview_item where session_id in (:ids) group by session_id
				""")
			.param("ids", sessionIds)
			.query(rs -> {
				result.put(rs.getLong("session_id"),
						new int[] { rs.getInt("total"), rs.getInt("answered"), rs.getInt("points") });
			});
		return result;
	}

	public List<AiSession.Item> items(long sessionId) {
		return jdbc.sql("select * from ai_interview_item where session_id = :s order by position")
			.param("s", sessionId)
			.query((rs, n) -> new AiSession.Item(rs.getInt("position"), rs.getString("slug"), rs.getString("topic"),
					rs.getString("title"), rs.getString("answer"), grade(rs.getString("grade")),
					rs.getString("follow_answer"), grade(rs.getString("follow_grade")), instant(rs, "answered_at")))
			.list();
	}

	/** @return false when the item was already answered (a second answer is refused) */
	public boolean saveAnswer(long sessionId, int position, String answer, Grade grade, Instant now) {
		return jdbc.sql("""
				update ai_interview_item set answer = :a, grade = cast(:g as jsonb), score = :score, answered_at = :now
				where session_id = :s and position = :p and answer is null
				""")
			.param("a", answer)
			.param("g", GradeJson.write(grade))
			.param("score", grade.score())
			.param("now", Timestamp.from(now))
			.param("s", sessionId)
			.param("p", position)
			.update() == 1;
	}

	/** @return false when the follow-up was already answered */
	public boolean saveFollow(long sessionId, int position, String answer, Grade grade) {
		return jdbc.sql("""
				update ai_interview_item set follow_answer = :a, follow_grade = cast(:g as jsonb), follow_score = :score
				where session_id = :s and position = :p and answer is not null and follow_answer is null
				""")
			.param("a", answer)
			.param("g", GradeJson.write(grade))
			.param("score", grade.score())
			.param("s", sessionId)
			.param("p", position)
			.update() == 1;
	}

	public void finish(long sessionId, Instant now) {
		jdbc.sql("update ai_interview_session set finished_at = :now where id = :s and finished_at is null")
			.param("now", Timestamp.from(now))
			.param("s", sessionId)
			.update();
	}

	/**
	 * Deletes the session's questions, answers and grading and marks the session deleted: the content-free row (time,
	 * tier, level, topic) stays so the admin list shows "deleted by the member" beside the cost; the call log keeps
	 * only token counts and cost. The member never sees it again.
	 */
	public boolean delete(long userId, UUID publicId, Instant now) {
		Optional<Long> id = jdbc.sql("""
				update ai_interview_session set deleted_at = :now
				where public_id = :p and user_id = :u and deleted_at is null returning id
				""")
			.param("now", Timestamp.from(now))
			.param("p", publicId)
			.param("u", userId)
			.query(Long.class)
			.optional();
		id.ifPresent(s -> jdbc.sql("delete from ai_interview_item where session_id = :s").param("s", s).update());
		return id.isPresent();
	}

	private static AiSession session(ResultSet rs, List<AiSession.Item> items) throws SQLException {
		return new AiSession(rs.getLong("id"), rs.getObject("public_id", UUID.class), rs.getLong("user_id"),
				rs.getString("lang"), rs.getString("level"), rs.getString("topic"), AiTier.valueOf(rs.getString("tier")),
				instant(rs, "created_at"), instant(rs, "finished_at"), items);
	}

	private static Grade grade(String json) {
		return json == null ? null : GradeJson.read(json);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp t = rs.getTimestamp(column);
		return t == null ? null : t.toInstant();
	}

}
