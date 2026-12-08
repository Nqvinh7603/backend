package com.vinhnq.api.activation.persistence;

import com.vinhnq.api.activation.domain.FunnelReport;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** funnel_event (one row per day, event, detail and subject) and its daily rollup funnel_daily. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class FunnelRepository {

	/** Owners and admins test the site all day: never counted. */
	private static final String NOT_STAFF = """
			not exists (select 1 from app_user u join role r on r.id = u.role_id
			            where u.id = %s and r.key in ('OWNER', 'ADMIN'))
			""";

	private final JdbcClient jdbc;

	/**
	 * Records the event once per (day, event, detail, subject) and bumps the daily rollup only for a new row. Staff
	 * rows are skipped. @return true when a new row was written
	 */
	public boolean record(LocalDate day, String event, String detail, String subject, Long userId) {
		return jdbc.sql("""
				with added as (
				    insert into funnel_event (day, event, detail, subject, user_id)
				    select :day, :event, :detail, :subject, cast(:userId as bigint)
				    where cast(:userId as bigint) is null or %s
				    on conflict (day, event, detail, subject) do nothing
				    returning 1)
				insert into funnel_daily (day, event, detail, subjects)
				select :day, :event, :detail, count(*) from added having count(*) > 0
				on conflict (day, event, detail) do update set subjects = funnel_daily.subjects + excluded.subjects
				""".formatted(NOT_STAFF.formatted("cast(:userId as bigint)")))
			.param("day", day)
			.param("event", event)
			.param("detail", detail)
			.param("subject", subject)
			.param("userId", userId)
			.update() == 1;
	}

	/** Rows of one event on one day whose subject starts with {@code subjectPrefix} (a per-address cap for guests). */
	public int countSubjects(LocalDate day, String event, String subjectPrefix) {
		return jdbc.sql("select count(*) from funnel_event where day = :day and event = :event and subject like :prefix")
			.param("day", day)
			.param("event", event)
			.param("prefix", subjectPrefix + "%")
			.query(Integer.class)
			.single();
	}

	/** Event totals (detail null) and per-detail rows over the 30 days up to {@code today}. */
	public List<FunnelReport.Row> counts(LocalDate today) {
		return jdbc.sql("""
				select e.event, case when grouping(e.detail) = 1 then null else e.detail end as detail,
				       count(distinct e.subject) filter (where e.day > :today - 7) as last7,
				       count(distinct e.subject) as last30
				from funnel_event e
				where e.day > :today - 30 and (e.user_id is null or %s)
				group by grouping sets ((e.event), (e.event, e.detail))
				""".formatted(NOT_STAFF.formatted("e.user_id")))
			.param("today", today)
			.query((rs, n) -> new FunnelReport.Row(rs.getString("event"), rs.getString("detail"), rs.getLong("last7"),
					rs.getLong("last30")))
			.list();
	}

	/** Rolled-up subjects per day and event (details summed) over the 30 days up to {@code today}. */
	public List<FunnelReport.Day> daily(LocalDate today) {
		return jdbc.sql("""
				select day, event, sum(subjects) as subjects from funnel_daily
				where day > :today - 30 group by day, event order by day, event
				""")
			.param("today", today)
			.query((rs, n) -> new FunnelReport.Day(rs.getObject("day", Date.class).toLocalDate(), rs.getString("event"),
					rs.getLong("subjects")))
			.list();
	}

}
