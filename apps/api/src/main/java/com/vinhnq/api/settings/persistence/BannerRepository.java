package com.vinhnq.api.settings.persistence;

import com.vinhnq.api.settings.domain.BannerAudience;
import com.vinhnq.api.settings.domain.SiteBanner;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** site_banner rows. One active banner per audience is the service's rule, checked under {@link #lockForEdit()}. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BannerRepository {

	private static final String SELECT = "select id, text_vi, text_en, link, starts_at, ends_at, active, updated_at, audiences from site_banner";

	private final JdbcClient jdbc;

	/** Every active banner, oldest first (their windows are the caller's check). */
	public List<SiteBanner> active() {
		return jdbc.sql(SELECT + " where active order by id").query(BannerRepository::banner).list();
	}

	/** Serializes banner edits for the rest of the transaction, so two saves cannot both pass the audience check. */
	public void lockForEdit() {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('site-banner-edit'))) l")
			.query((rs, n) -> 1)
			.list();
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

	public long insert(String textVi, String textEn, String link, Instant startsAt, Instant endsAt, boolean active,
			List<BannerAudience> audiences, long by) {
		return jdbc.sql("""
				insert into site_banner (text_vi, text_en, link, starts_at, ends_at, active, audiences, updated_by)
				values (:vi, :en, :link, :startsAt, :endsAt, :active, cast(:audiences as varchar(8)[]), :by)
				returning id
				""")
			.param("vi", textVi)
			.param("en", textEn)
			.param("link", link)
			.param("startsAt", ts(startsAt))
			.param("endsAt", ts(endsAt))
			.param("active", active)
			.param("audiences", pgArray(audiences))
			.param("by", by)
			.query(Long.class)
			.single();
	}

	public boolean update(long id, String textVi, String textEn, String link, Instant startsAt, Instant endsAt,
			boolean active, List<BannerAudience> audiences, long by) {
		return jdbc.sql("""
				update site_banner set text_vi = :vi, text_en = :en, link = :link, starts_at = :startsAt,
				  ends_at = :endsAt, active = :active, audiences = cast(:audiences as varchar(8)[]),
				  updated_at = now(), updated_by = :by
				where id = :id
				""")
			.param("vi", textVi)
			.param("en", textEn)
			.param("link", link)
			.param("startsAt", ts(startsAt))
			.param("endsAt", ts(endsAt))
			.param("active", active)
			.param("audiences", pgArray(audiences))
			.param("by", by)
			.param("id", id)
			.update() == 1;
	}

	public boolean delete(long id) {
		return jdbc.sql("delete from site_banner where id = :id").param("id", id).update() == 1;
	}

	/** A Postgres array literal such as {GUEST,FREE}: enum names need no quoting. */
	private static String pgArray(List<BannerAudience> audiences) {
		return audiences.stream().map(Enum::name).collect(Collectors.joining(",", "{", "}"));
	}

	private static List<BannerAudience> audiences(ResultSet rs) throws SQLException {
		Array array = rs.getArray("audiences");
		if (array == null) {
			return BannerAudience.ALL;
		}
		Object[] names = (Object[]) array.getArray();
		return BannerAudience.normalize(Arrays.stream(names).map(n -> BannerAudience.valueOf((String) n)).toList());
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
				instant(rs, "starts_at"), instant(rs, "ends_at"), rs.getBoolean("active"), instant(rs, "updated_at"),
				audiences(rs));
	}

}
