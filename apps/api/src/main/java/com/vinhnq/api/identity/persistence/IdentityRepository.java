package com.vinhnq.api.identity.persistence;

import com.vinhnq.api.identity.domain.LinkedIdentity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** user_identity (V48): one row per (member, provider), unique per provider account. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class IdentityRepository {

	private static final String COLUMNS = "user_id, provider, provider_user_id, username, avatar_url, email_verified, linked_at";

	private final JdbcClient jdbc;

	public Optional<LinkedIdentity> find(long userId, String provider) {
		return jdbc.sql("select " + COLUMNS + " from user_identity where user_id = :userId and provider = :provider")
			.param("userId", userId)
			.param("provider", provider)
			.query(IdentityRepository::identity)
			.optional();
	}

	public Optional<LinkedIdentity> findByProviderId(String provider, String providerUserId) {
		return jdbc
			.sql("select " + COLUMNS + " from user_identity where provider = :provider and provider_user_id = :id")
			.param("provider", provider)
			.param("id", providerUserId)
			.query(IdentityRepository::identity)
			.optional();
	}

	/**
	 * Links unless either unique key is already taken (this provider account, or this member's provider slot); the
	 * caller reads the winner back. Safe against a concurrent link of the same account.
	 */
	public boolean insert(long userId, String provider, String providerUserId, String username, String avatarUrl,
			boolean emailVerified) {
		return jdbc.sql("""
				insert into user_identity (user_id, provider, provider_user_id, username, avatar_url, email_verified)
				values (:userId, :provider, :id, :username, :avatarUrl, :emailVerified)
				on conflict do nothing
				""")
			.param("userId", userId)
			.param("provider", provider)
			.param("id", providerUserId)
			.param("username", username)
			.param("avatarUrl", avatarUrl)
			.param("emailVerified", emailVerified)
			.update() == 1;
	}

	/** Username and avatar as the provider shows them now (a GitHub login can be renamed). */
	public void refresh(String provider, String providerUserId, String username, String avatarUrl) {
		jdbc.sql("""
				update user_identity set username = :username, avatar_url = :avatarUrl
				where provider = :provider and provider_user_id = :id
				  and (username is distinct from :username or avatar_url is distinct from :avatarUrl)
				""")
			.param("provider", provider)
			.param("id", providerUserId)
			.param("username", username)
			.param("avatarUrl", avatarUrl)
			.update();
	}

	public boolean delete(long userId, String provider) {
		return jdbc.sql("delete from user_identity where user_id = :userId and provider = :provider")
			.param("userId", userId)
			.param("provider", provider)
			.update() == 1;
	}

	public boolean hasVerifiedIdentity(long userId) {
		return jdbc.sql("select exists (select 1 from user_identity where user_id = :userId and email_verified)")
			.param("userId", userId)
			.query(Boolean.class)
			.single();
	}

	/** Serialises link / unlink of one member (row lock on the user), so the "another way to sign in" check holds. */
	public void lockUser(long userId) {
		jdbc.sql("select id from app_user where id = :userId for update")
			.param("userId", userId)
			.query(Long.class)
			.optional();
	}

	private static LinkedIdentity identity(ResultSet rs, int row) throws SQLException {
		return new LinkedIdentity(rs.getLong("user_id"), rs.getString("provider"), rs.getString("provider_user_id"),
				rs.getString("username"), rs.getString("avatar_url"), rs.getBoolean("email_verified"),
				rs.getTimestamp("linked_at").toInstant());
	}

}
