package com.vinhnq.api.acquisition.persistence;

import com.vinhnq.api.acquisition.domain.SourceStats;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AcquisitionRepository {

	private final JdbcClient jdbc;

	public void countLanding(String source) {
		countLanding(source, null);
	}

	public void countLanding(String source, LocalDate day) {
		jdbc.sql("""
				insert into landing_daily (day, source, visitors) values (coalesce(:day, (now() at time zone 'Asia/Ho_Chi_Minh')::date), :source, 1)
				on conflict (day, source) do update set visitors = landing_daily.visitors + 1
				""").param("source", source).param("day", day).update();
	}

	/**
	 * Records the member's first source, only for an account created in the last 24 hours (an old member who comes back
	 * through a new link is not a new sign-up) and only once. @return true when this call stored it.
	 */
	public boolean attribute(long userId, String source) {
		return jdbc.sql("""
				insert into signup_source (user_id, source)
				select u.id, :source from app_user u where u.id = :userId and u.created_at > now() - interval '24 hours'
				on conflict (user_id) do nothing
				""").param("userId", userId).param("source", source).update() == 1;
	}

	/** Per source over the last {@code days} days (Vietnam calendar), biggest first. */
	public List<SourceStats> stats(int days) {
		return jdbc.sql("""
				with since as (select ((now() at time zone 'Asia/Ho_Chi_Minh')::date - (:days - 1)) as day),
				visits as (
				    select source, sum(visitors) as visitors from landing_daily, since
				    where landing_daily.day >= since.day group by source),
				signups as (
				    select s.source, count(*) as signups,
				           count(*) filter (where exists (
				               select 1 from entitlement e where e.user_id = s.user_id and e.source = 'PAYMENT')) as paid
				    from signup_source s, since
				    where (s.created_at at time zone 'Asia/Ho_Chi_Minh')::date >= since.day group by s.source)
				select coalesce(v.source, g.source) as source, coalesce(v.visitors, 0) as visitors,
				       coalesce(g.signups, 0) as signups, coalesce(g.paid, 0) as paid
				from visits v full join signups g on g.source = v.source
				order by signups desc, visitors desc, source
				""")
			.param("days", days)
			.query((rs, row) -> new SourceStats(rs.getString("source"), rs.getLong("visitors"), rs.getLong("signups"),
					rs.getLong("paid")))
			.list();
	}

}
