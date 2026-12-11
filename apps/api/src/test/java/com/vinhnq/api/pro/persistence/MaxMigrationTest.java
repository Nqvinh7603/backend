package com.vinhnq.api.pro.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.PlanTier;
import com.zaxxer.hikari.HikariDataSource;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * V46 (Pro Max) on a database migrated to V45 and filled like production: paid 3-month Pro, lifetime Pro, a gift, a
 * launch-week order with its bonus month stacked after it, an expired and a revoked grant, open and confirmed orders.
 * Given that data, when V46 runs, then every row becomes PRO in the new model and nobody's access end changes.
 */
class MaxMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	@Test
	void givenProductionLikeProData_whenV46Runs_thenEverythingIsProAndNoEndDateChanges() {
		HikariDataSource main = (HikariDataSource) dataSource;
		String db = "mig_max_" + UUID.randomUUID().toString().substring(0, 8);
		adminSql("create database " + db);
		try {
			String url = main.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + db + "$1");
			DriverManagerDataSource ds = new DriverManagerDataSource(url, main.getUsername(), main.getPassword());
			JdbcTemplate sql = new JdbcTemplate(ds);
			Flyway.configure().dataSource(ds).locations("classpath:db/migration").target("45").load().migrate();

			Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
			Map<String, Long> users = new HashMap<>();
			for (String name : List.of("paid", "lifetime", "gift", "bonus", "expired", "revoked", "pending")) {
				users.put(name, sql.queryForObject("insert into app_user (google_sub, email, role_id)"
						+ " values (?, ?, (select id from role where key = 'MEMBER')) returning id",
						Long.class, "sub-" + name + "-" + db, name + "@" + db + ".test"));
			}
			// Paid 3 months (confirmed order), 40 days ago.
			long paidOrder = order(sql, users.get("paid"), "SRPAYD2", "PRO_3M", 79000, 3, "CONFIRMED");
			Instant paidStart = now.minus(Duration.ofDays(40));
			entitlement(sql, users.get("paid"), "PAYMENT", paidStart, months(paidStart, 3), paidOrder, null);
			// Lifetime Pro, plus an older 3-month grant it replaced (revoked).
			long lifeOrder = order(sql, users.get("lifetime"), "SRWFE22", "PRO_LIFE", 299000, 36, "CONFIRMED");
			entitlement(sql, users.get("lifetime"), "PAYMENT", now.minus(Duration.ofDays(3)), null, lifeOrder, null);
			entitlement(sql, users.get("lifetime"), "MANUAL", now.minus(Duration.ofDays(9)), now.plus(Duration.ofDays(20)),
					null, now.minus(Duration.ofDays(3)));
			// Gift code: 30 days from 5 days ago.
			entitlement(sql, users.get("gift"), "GIFT", now.minus(Duration.ofDays(5)), now.plus(Duration.ofDays(25)), null,
					null);
			// Launch week: a 3-month order and its bonus month stacked right after it.
			long bonusOrder = order(sql, users.get("bonus"), "SRBNS22", "PRO_3M", 79000, 3, "CONFIRMED");
			sql.update("update payment_order set bonus_months = 1 where id = ?", bonusOrder);
			Instant bonusStart = now.minus(Duration.ofDays(2));
			Instant threeMonths = months(bonusStart, 3);
			entitlement(sql, users.get("bonus"), "PAYMENT", bonusStart, threeMonths, bonusOrder, null);
			entitlement(sql, users.get("bonus"), "PAYMENT", threeMonths, months(threeMonths, 1), null, null);
			// Expired, revoked, and an unpaid open order.
			entitlement(sql, users.get("expired"), "INVITE", now.minus(Duration.ofDays(60)), now.minus(Duration.ofDays(1)),
					null, null);
			entitlement(sql, users.get("revoked"), "MANUAL", now.minus(Duration.ofDays(5)), now.plus(Duration.ofDays(5)),
					null, now.minus(Duration.ofDays(1)));
			order(sql, users.get("pending"), "SRPEND2", "PRO_12M", 199000, 12, "PENDING");

			List<Map<String, Object>> rowsBefore = sql.queryForList(
					"select id, user_id, source, starts_at, expires_at, revoked_at, order_id from entitlement order by id");
			Map<Long, AccessTimeline> before = timelines(sql, users, now);

			Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().migrate();

			assertThat(sql.queryForList(
					"select id, user_id, source, starts_at, expires_at, revoked_at, order_id from entitlement order by id"))
				.isEqualTo(rowsBefore);
			assertThat(sql.queryForList("select distinct plan from entitlement", String.class)).containsExactly("PRO");
			assertThat(sql.queryForList("select distinct tier from payment_order", String.class)).containsExactly("PRO");
			assertThat(sql.queryForObject("select count(*) from payment_order where lifetime_discount", Integer.class))
				.isZero();
			assertThat(sql.queryForObject("select count(*) from entitlement_shift", Integer.class)).isZero();
			Map<Long, AccessTimeline> after = timelines(sql, users, now);
			assertThat(after).isEqualTo(before);
			assertThat(after.get(users.get("paid")).accessUntil()).isEqualTo(months(paidStart, 3));
			assertThat(after.get(users.get("lifetime")).lifetime()).isTrue();
			assertThat(after.get(users.get("bonus")).accessUntil()).isEqualTo(months(threeMonths, 1));
			assertThat(after.get(users.get("expired")).active()).isFalse();
			assertThat(after.get(users.get("revoked")).active()).isFalse();
			assertThat(after.values()).noneMatch(AccessTimeline::max);

			// New plans, switched off launch, and a launch voucher with no dates yet.
			assertThat(sql.queryForList("select code || ':' || price_vnd || ':' || months || ':' || tier from pro_plan"
					+ " where tier = 'MAX' order by sort_order", String.class))
				.containsExactly("MAX_1M:99000:1:MAX", "MAX_3M:249000:3:MAX", "MAX_12M:699000:12:MAX");
			assertThat(sql.queryForList("select distinct tier from pro_plan where code like 'PRO_%'", String.class))
				.containsExactly("PRO");
			// Off until launched (since V56 the switch is the pro_max feature flag: STAFF = preview only).
			assertThat(sql.queryForObject("select audience from feature_flag where key = 'pro_max'", String.class))
				.isEqualTo("STAFF");
			assertThat(sql.queryForMap("select active, starts_at, ends_at, percent_off from pro_voucher where code = 'MAXLAUNCH'"))
				.containsEntry("active", false)
				.containsEntry("starts_at", null)
				.containsEntry("percent_off", 30);
		}
		finally {
			adminSql("drop database if exists " + db + " with (force)");
		}
	}

	private static Instant months(Instant from, int months) {
		return from.atOffset(ZoneOffset.UTC).plusMonths(months).toInstant();
	}

	private static long order(JdbcTemplate sql, long userId, String code, String plan, int amount, int months,
			String status) {
		return sql.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, expires_at,
				                           confirmed_at)
				values (?, ?, ?, ?, ?, ?, ?, now() + interval '1 day', case when ? = 'CONFIRMED' then now() end)
				returning id""", Long.class, code, userId, plan, amount, amount, months, status, status);
	}

	private static void entitlement(JdbcTemplate sql, long userId, String source, Instant start, Instant end,
			Long orderId, Instant revokedAt) {
		sql.update("""
				insert into entitlement (user_id, source, starts_at, expires_at, order_id, revoked_at)
				values (?, ?, ?, ?, ?, ?)""", userId, source, Timestamp.from(start),
				end == null ? null : Timestamp.from(end), orderId, revokedAt == null ? null : Timestamp.from(revokedAt));
	}

	/** Each user's access as the API computes it, from their live rows (the same query shape as liveFor). */
	private static Map<Long, AccessTimeline> timelines(JdbcTemplate sql, Map<String, Long> users, Instant now) {
		Map<Long, AccessTimeline> out = new HashMap<>();
		for (long userId : users.values()) {
			List<Entitlement> live = sql.query("""
					select id, user_id, source, starts_at, expires_at, order_id, created_at, revoked_at from entitlement
					where user_id = ? and revoked_at is null and (expires_at is null or expires_at > ?)
					order by starts_at, id""", (rs, n) -> new Entitlement(rs.getLong("id"), rs.getLong("user_id"),
					EntitlementSource.valueOf(rs.getString("source")), rs.getTimestamp("starts_at").toInstant(),
					rs.getTimestamp("expires_at") == null ? null : rs.getTimestamp("expires_at").toInstant(), null, null,
					null, rs.getTimestamp("created_at").toInstant(), null, PlanTier.PRO), userId, Timestamp.from(now));
			out.put(userId, AccessTimeline.of(live, now));
		}
		return out;
	}

	/**
	 * CREATE / DROP DATABASE on one pooled connection with the app's 5 s statement_timeout lifted: on a busy CI host
	 * they can take longer (flaky 11/12/2026). They cannot run in a transaction, so SET LOCAL is not an option.
	 */
	private void adminSql(String sql) {
		jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Void>) connection -> {
			try (java.sql.Statement statement = connection.createStatement()) {
				statement.execute("set statement_timeout = 0");
				try {
					statement.execute(sql);
				}
				finally {
					statement.execute("reset statement_timeout");
				}
			}
			return null;
		});
	}

}
