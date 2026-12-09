package com.vinhnq.api.activation.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who came back on day 2: members who signed up on the Vietnam day before {@code today} and were active today (a
 * request on a live session, a sign-in, a question read, a progress sync or today's challenge). Reads other modules'
 * tables read-only, as plain SQL.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReturnRepository {

	private final JdbcClient jdbc;

	/**
	 * @param signupStart start of the sign-up day (Vietnam midnight), {@code dayStart} start of today
	 */
	public List<Long> returnedOn(LocalDate today, Instant signupStart, Instant dayStart) {
		return jdbc.sql("""
				select u.id from app_user u
				where u.created_at >= :signupStart and u.created_at < :dayStart
				  and not exists (select 1 from funnel_event f where f.day = :today and f.event = 'returned_day2'
				                  and f.subject = 'u:' || u.id)
				  and (u.last_login_at >= :dayStart
				       or exists (select 1 from spring_session s where s.principal_name = u.id::text
				                  and s.last_access_time >= :dayStartMillis)
				       or exists (select 1 from question_read q where q.user_id = u.id and q.day = :today)
				       or exists (select 1 from user_progress p where p.user_id = u.id and p.updated_at >= :dayStart)
				       or exists (select 1 from daily_challenge_done c where c.user_id = u.id and c.day = :today))
				order by u.id
				""")
			.param("signupStart", Timestamp.from(signupStart))
			.param("dayStart", Timestamp.from(dayStart))
			.param("dayStartMillis", dayStart.toEpochMilli())
			.param("today", today)
			.query(Long.class)
			.list();
	}

}
