package com.vinhnq.api;

import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

/**
 * Not a test: seeds a production-shaped volume (50k members, their Pro periods, orders, presence) and prints
 * EXPLAIN (ANALYZE, BUFFERS) timings of the heaviest admin / hot reads. Run on demand:
 * {@code ./mvnw test -Dtest.excludedGroups= -Dtest=SqlPlanBench -Dbench=true}; output lines start with "PLAN".
 */
@Tag("bench")
@Slf4j
@EnabledIfSystemProperty(named = "bench", matches = "true")
class SqlPlanBench extends IntegrationTestSupport {

	@Test
	void plans() {
		jdbc.execute("""
				insert into app_user (google_sub, email, name, role_id, status, username, created_at)
				select 'g' || i, 'u' || i || '@example.com', 'User ' || i, (select id from role where key = 'MEMBER'),
				       'ACTIVE', 'user' || i, now() - (i % 400) * interval '1 day'
				from generate_series(1, 50000) i
				""");
		jdbc.execute("""
				insert into entitlement (user_id, source, starts_at, expires_at, created_at)
				select u.id, case when u.id % 3 = 0 then 'PAYMENT' else 'MANUAL' end, now() - interval '10 days',
				       case when u.id % 5 = 0 then null else now() + (u.id % 90) * interval '1 day' end, now()
				from app_user u where u.id % 4 = 0
				""");
		jdbc.execute("""
				insert into user_presence (user_id, last_seen_at)
				select u.id, now() - (u.id % 600) * interval '1 minute' from app_user u where u.id % 2 = 0
				""");
		jdbc.execute("analyze");
		for (String sql : List.of(
				"select count(*) from user_presence where last_seen_at > now() - interval '2 minutes'",
				"""
				select count(*) as all_count, count(*) filter (where p.active) as pro_count
				from app_user u join role r on r.id = u.role_id left join user_presence up on up.user_id = u.id
				left join lateral (select bool_or(e.starts_at <= now()) as active from entitlement e
				  where e.user_id = u.id and e.revoked_at is null and (e.expires_at is null or e.expires_at > now())) p on true
				""",
				"""
				select u.id from app_user u join role r on r.id = u.role_id left join user_presence up on up.user_id = u.id
				left join lateral (select bool_or(e.starts_at <= now()) as active from entitlement e
				  where e.user_id = u.id and e.revoked_at is null and (e.expires_at is null or e.expires_at > now())) p on true
				where true order by u.id desc limit 25 offset 2000
				""",
				"""
				select u.id from app_user u join role r on r.id = u.role_id left join user_presence up on up.user_id = u.id
				left join lateral (select bool_or(e.starts_at <= now()) as active from entitlement e
				  where e.user_id = u.id and e.revoked_at is null and (e.expires_at is null or e.expires_at > now())) p on true
				where u.id < (select max(id) - 2000 from app_user) order by u.id desc limit 25
				""",
				"""
				select count(*) as all_count, count(*) filter (where p.active) as pro_count
				from app_user u join role r on r.id = u.role_id left join user_presence up on up.user_id = u.id
				left join (select e.user_id, bool_or(e.starts_at <= now()) as active from entitlement e
				  where e.revoked_at is null and (e.expires_at is null or e.expires_at > now()) group by e.user_id) p on p.user_id = u.id
				""",
				"select count(distinct user_id) from entitlement where revoked_at is null and starts_at <= now() and (expires_at is null or expires_at > now())")) {
			List<String> plan = jdbc.queryForList("explain (analyze, buffers) " + sql, String.class);
			String timing = plan.stream().filter(l -> l.startsWith("Execution Time")).findFirst().orElse("?");
			log.info("PLAN {} | {} | top: {}", timing, sql.strip().replaceAll("\\s+", " ").substring(0, Math.min(90, sql.strip().length())),
					plan.get(0).strip());
			plan.stream().filter(l -> l.contains("Seq Scan")).forEach(l -> log.info("PLAN   {}", l.strip()));
		}
	}

}
