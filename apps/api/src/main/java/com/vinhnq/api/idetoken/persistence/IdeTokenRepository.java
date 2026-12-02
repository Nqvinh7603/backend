package com.vinhnq.api.idetoken.persistence;

import com.vinhnq.api.idetoken.domain.IdeToken;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class IdeTokenRepository {

	private final JdbcClient jdbc;

	public long insert(long userId, String name, String hash, String prefix, int ttlDays) {
		return jdbc.sql("""
				insert into ide_token (user_id, name, token_hash, prefix, expires_at)
				values (:userId, :name, :hash, :prefix, now() + :days * interval '1 day') returning id
				""")
			.param("userId", userId)
			.param("name", name)
			.param("hash", hash)
			.param("prefix", prefix)
			.param("days", ttlDays)
			.query(Long.class)
			.single();
	}

	/** Live tokens (not revoked, not expired), newest first. */
	public List<IdeToken> active(long userId) {
		return jdbc.sql("""
				select id, name, prefix, created_at, expires_at, last_used_at from ide_token
				where user_id = :userId and revoked_at is null and expires_at > now() order by id desc
				""").param("userId", userId).query(IdeTokenRepository::token).list();
	}

	/** Serialises concurrent creates of one member (row lock on the user), so the 5-token cap cannot be raced. */
	public void lockUser(long userId) {
		jdbc.sql("select id from app_user where id = :userId for update").param("userId", userId).query(Long.class).optional();
	}

	public boolean revoke(long userId, long id) {
		return jdbc.sql("update ide_token set revoked_at = now() where id = :id and user_id = :userId and revoked_at is null")
			.param("id", id)
			.param("userId", userId)
			.update() == 1;
	}

	/** The owner of a live token, by the hash of its secret. */
	public Optional<Long> ownerOf(String hash) {
		return jdbc.sql("""
				select user_id from ide_token where token_hash = :hash and revoked_at is null and expires_at > now()
				""").param("hash", hash).query(Long.class).optional();
	}

	/** At most one write every 5 minutes per token, so a polling plugin does not write on every request. */
	public void touch(String hash) {
		jdbc.sql("""
				update ide_token set last_used_at = now()
				where token_hash = :hash and (last_used_at is null or last_used_at < now() - interval '5 minutes')
				""").param("hash", hash).update();
	}

	private static IdeToken token(ResultSet rs, int row) throws SQLException {
		return new IdeToken(rs.getLong("id"), rs.getString("name"), rs.getString("prefix"), instant(rs, "created_at"),
				instant(rs, "expires_at"), instant(rs, "last_used_at"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		var value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
