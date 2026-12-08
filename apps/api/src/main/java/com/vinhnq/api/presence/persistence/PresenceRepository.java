package com.vinhnq.api.presence.persistence;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** user_presence (V45): each user's last "online now" heartbeat. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PresenceRepository {

	private final JdbcClient jdbc;

	/**
	 * One statement, no read first: inserts the row, or moves {@code last_seen_at} when the stored one is older than
	 * {@code throttle}. An earlier heartbeat writes nothing (at most one write per user per {@code throttle}).
	 * @return true when a row was written
	 */
	public boolean touch(long userId, Instant now, Duration throttle) {
		return jdbc.sql("""
				insert into user_presence (user_id, last_seen_at) values (:u, :now)
				on conflict (user_id) do update set last_seen_at = excluded.last_seen_at
				where user_presence.last_seen_at < excluded.last_seen_at - make_interval(secs => :throttle)
				""")
			.param("u", userId)
			.param("now", Timestamp.from(now))
			.param("throttle", throttle.toSeconds())
			.update() == 1;
	}

	/** Active plain members (role MEMBER) with a heartbeat after {@code since}. Rides user_presence_seen_ix. */
	public long countMembersSince(Instant since) {
		return jdbc.sql("""
				select count(*) from user_presence p
				join app_user u on u.id = p.user_id
				join role r on r.id = u.role_id
				where p.last_seen_at > :since and r.key = 'MEMBER' and u.status = 'ACTIVE'
				""")
			.param("since", Timestamp.from(since))
			.query(Long.class)
			.single();
	}

}
