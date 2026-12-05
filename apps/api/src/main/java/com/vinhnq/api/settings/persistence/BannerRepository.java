package com.vinhnq.api.settings.persistence;

import com.vinhnq.api.settings.domain.SiteBanner;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** site_banner rows; the unique partial index keeps at most one active. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BannerRepository {

	private static final String SELECT = "select id, text_vi, text_en, link, starts_at, ends_at, active, updated_at from site_banner";

	private final JdbcClient jdbc;

	public Optional<SiteBanner> active() {
		return jdbc.sql(SELECT + " where active").query(BannerRepository::banner).optional();
	}

	public Optional<SiteBanner> find(long id) {
		return jdbc.sql(SELECT + " where id = :id").param("id", id).query(BannerRepository::banner).optional();
	}

	public List<SiteBanner> recent(int limit) {
		return jdbc.sql(SELECT + " order by active desc, id desc limit :limit")
			.param("limit", limit)
			.query(BannerRepository::banner)
			.list();
	}

	/** Turns every other banner off (call before activating {@code keepId}; -1 = all). */
	public void deactivateOthers(long keepId) {
		jdbc.sql("update site_banner set active = false, updated_at = now() where active and id <> :id")
			.param("id", keepId)
			.update();
	}

	public long insert(String textVi, String textEn, String link, Instant startsAt, Instant endsAt, boolean active,
			long by) {
		return jdbc.sql("""
				insert into site_banner (text_vi, text_en, link, starts_at, ends_at, active, updated_by)
				values (:vi, :en, :link, :startsAt, :endsAt, :active, :by) returning id
				""")
			.param("vi", textVi)
			.param("en", textEn)
			.param("link", link)
			.param("startsAt", ts(startsAt))
			.param("endsAt", ts(endsAt))
			.param("active", active)
			.param("by", by)
			.query(Long.class)
			.single();
	}

	public boolean update(long id, String textVi, String textEn, String link, Instant startsAt, Instant endsAt,
			boolean active, long by) {
		return jdbc.sql("""
				update site_banner set text_vi = :vi, text_en = :en, link = :link, starts_at = :startsAt,
				  ends_at = :endsAt, active = :active, updated_at = now(), updated_by = :by
				where id = :id
				""")
			.param("vi", textVi)
			.param("en", textEn)
			.param("link", link)
			.param("startsAt", ts(startsAt))
			.param("endsAt", ts(endsAt))
			.param("active", active)
			.param("by", by)
			.param("id", id)
			.update() == 1;
	}

	public boolean delete(long id) {
		return jdbc.sql("delete from site_banner where id = :id").param("id", id).update() == 1;
	}

	private static Timestamp ts(Instant instant) {
		return instant == null ? null : Timestamp.from(instant);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	private static SiteBanner banner(ResultSet rs, int n) throws SQLException {
		return new SiteBanner(rs.getLong("id"), rs.getString("text_vi"), rs.getString("text_en"), rs.getString("link"),
				instant(rs, "starts_at"), instant(rs, "ends_at"), rs.getBoolean("active"), instant(rs, "updated_at"));
	}

}
