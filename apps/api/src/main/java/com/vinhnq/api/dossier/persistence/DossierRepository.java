package com.vinhnq.api.dossier.persistence;

import com.vinhnq.api.dossier.domain.DossierContent;
import com.vinhnq.api.dossier.domain.DossierViews.Dossier;
import com.vinhnq.api.dossier.domain.DossierViews.DossierSummary;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Dossiers of a member. Every statement carries {@code user_id}, so another member's id is simply "not found". Order is
 * newest first ({@code created_at desc, id desc}), which is also what "newest" means for the read-only rule.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class DossierRepository {

	private static final String SUMMARY = "id, title, stack, story_filled, answered_ok, answered_no, pitch_words, version, created_at, updated_at";

	private static final String FULL = "id, title, data::text as data, version, created_at, updated_at";

	private final JdbcClient jdbc;

	/** Serialises creation per member (row lock on the user) so two tabs cannot race past the cap. */
	public void lockUser(long userId) {
		jdbc.sql("select id from app_user where id = :u for update").param("u", userId).query(Long.class).optional();
	}

	public int count(long userId) {
		return jdbc.sql("select count(*) from project_dossier where user_id = :u")
			.param("u", userId)
			.query(Integer.class)
			.single();
	}

	/** Id of the member's newest dossier, if any. */
	public Optional<Long> newestId(long userId) {
		return jdbc.sql("select id from project_dossier where user_id = :u order by created_at desc, id desc limit 1")
			.param("u", userId)
			.query(Long.class)
			.optional();
	}

	/** At most {@code limit} rows, newest first (the cap keeps this small; no paging needed). */
	public List<DossierSummary> list(long userId, int limit) {
		return jdbc
			.sql("select " + SUMMARY
					+ " from project_dossier where user_id = :u order by created_at desc, id desc limit :limit")
			.param("u", userId)
			.param("limit", limit)
			.query(DossierRepository::summary)
			.list();
	}

	public Optional<Dossier> find(long userId, long id) {
		return jdbc.sql("select " + FULL + " from project_dossier where id = :id and user_id = :u")
			.param("id", id)
			.param("u", userId)
			.query(DossierRepository::full)
			.optional();
	}

	public long insert(long userId, String title, DossierContent content) {
		return jdbc.sql("""
				insert into project_dossier (user_id, title, data, stack, story_filled, answered_ok, answered_no, pitch_words)
				values (:u, :t, cast(:d as jsonb), :s, :sf, :ok, :no, :pw) returning id""")
			.param("u", userId)
			.param("t", title)
			.param("d", content.json())
			.param("s", content.stack().toArray(String[]::new))
			.param("sf", content.storyFilled())
			.param("ok", content.answeredOk())
			.param("no", content.answeredNo())
			.param("pw", content.pitchWords())
			.query(Long.class)
			.single();
	}

	/** Compare-and-set on {@code version}: false when the row is gone or someone saved first. */
	public boolean updateIfVersion(long userId, long id, long baseVersion, String title, DossierContent content) {
		return jdbc.sql("""
				update project_dossier
				set title = :t, data = cast(:d as jsonb), stack = :s, story_filled = :sf, answered_ok = :ok,
				    answered_no = :no, pitch_words = :pw, version = version + 1, updated_at = now()
				where id = :id and user_id = :u and version = :v""")
			.param("t", title)
			.param("d", content.json())
			.param("s", content.stack().toArray(String[]::new))
			.param("sf", content.storyFilled())
			.param("ok", content.answeredOk())
			.param("no", content.answeredNo())
			.param("pw", content.pitchWords())
			.param("id", id)
			.param("u", userId)
			.param("v", baseVersion)
			.update() == 1;
	}

	public boolean delete(long userId, long id) {
		return jdbc.sql("delete from project_dossier where id = :id and user_id = :u")
			.param("id", id)
			.param("u", userId)
			.update() == 1;
	}

	private static DossierSummary summary(ResultSet rs, int row) throws SQLException {
		return new DossierSummary(rs.getLong("id"), rs.getString("title"), strings(rs.getArray("stack")),
				rs.getInt("story_filled"), rs.getInt("answered_ok"), rs.getInt("answered_no"), rs.getInt("pitch_words"),
				rs.getLong("version"), rs.getTimestamp("created_at").toInstant(),
				rs.getTimestamp("updated_at").toInstant(), false);
	}

	private static Dossier full(ResultSet rs, int row) throws SQLException {
		return new Dossier(rs.getLong("id"), rs.getString("title"), rs.getString("data"), rs.getLong("version"),
				rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(), false);
	}

	private static List<String> strings(Array array) throws SQLException {
		return array == null ? List.of() : List.of((String[]) array.getArray());
	}

}
