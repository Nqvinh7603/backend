package com.vinhnq.api.pro.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.domain.Plan;
import com.zaxxer.hikari.HikariDataSource;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * V91 (prices from 01/01/2027 00:00 Vietnam time) on the plans production sold on 23/12/2026, PRO_3M and lifetime still
 * carrying their 13/12 price in the schedule slot. When V91 runs, then nothing changes until the last millisecond of
 * 2026; from that instant every plan costs what the owner approved and lifetime is not sold.
 */
class Prices2027MigrationTest extends IntegrationTestSupport {

	/** 01/01/2027 00:00 in Vietnam. */
	private static final Instant SWITCH = Instant.parse("2026-12-31T17:00:00Z");

	private static final Instant LAST_MILLISECOND = SWITCH.minusMillis(1);

	private static final Map<String, Integer> SOLD_ON_23_DECEMBER = Map.of("PRO_7D", 19000, "PRO_1M", 45000, "PRO_3M",
			109000, "PRO_12M", 199000, "PRO_LIFE", 299000, "MAX_1M", 99000, "MAX_3M", 249000, "MAX_12M", 699000);

	private static final Map<String, Integer> APPROVED_FOR_2027 = Map.of("PRO_7D", 19000, "PRO_1M", 69000, "PRO_3M",
			149000, "PRO_12M", 349000, "MAX_1M", 149000, "MAX_3M", 349000, "MAX_12M", 899000);

	@Autowired
	DataSource dataSource;

	private final String schema = "prices_" + System.nanoTime();

	private final String plans = schema + ".pro_plan";

	private final String banners = schema + ".site_banner";

	/** Production rows on V90 (the test-only migrations change some of them, so they are written out here). */
	@BeforeEach
	void productionOn23December() {
		migrate("90");
		Timestamp switch1312 = Timestamp.from(Instant.parse("2026-12-12T17:00:00Z"));
		SOLD_ON_23_DECEMBER.forEach((code, price) -> jdbc.update("update " + plans
				+ " set price_vnd = ?, active = true, next_price_vnd = null, next_price_from = null where code = ?", price,
				code));
		jdbc.update("update " + plans + " set price_vnd = 79000, next_price_vnd = 109000, next_price_from = ?"
				+ " where code = 'PRO_3M'", switch1312);
		jdbc.update("update " + plans + " set next_price_vnd = 299000, next_price_from = ? where code = 'PRO_LIFE'",
				switch1312);
	}

	@AfterEach
	void dropSchema() {
		jdbc.execute("drop schema if exists " + schema + " cascade");
	}

	@Test
	void givenPlansAsSoldOn23December_whenV91Runs_thenNothingChangesBefore2027_andTheApprovedPricesApplyFromIt() {
		Map<String, Integer> before = asThePreviousReleaseReads(LAST_MILLISECOND);
		assertThat(before).containsAllEntriesOf(SOLD_ON_23_DECEMBER);

		migrate("91");

		assertThat(sold(LAST_MILLISECOND)).isEqualTo(before);
		assertThat(asThePreviousReleaseReads(LAST_MILLISECOND)).as("the old release next to the new one during the deploy")
			.isEqualTo(before);
		// Notebooks, the combo, the course and the 7-day plan cost the same in 2027.
		Map<String, Integer> expected = new TreeMap<>(before);
		expected.remove("PRO_LIFE");
		expected.putAll(APPROVED_FOR_2027);
		assertThat(sold(SWITCH)).isEqualTo(expected);
	}

	@Test
	void givenAPlanAnAdminSavedAfter13December_whenV91Runs_thenItsPriceStaysUntil2027() {
		jdbc.update("update " + plans + " set price_vnd = 119000, next_price_vnd = null, next_price_from = null"
				+ " where code = 'PRO_3M'");

		migrate("91");

		assertThat(sold(LAST_MILLISECOND)).containsEntry("PRO_3M", 119000);
		assertThat(sold(SWITCH)).containsEntry("PRO_3M", 149000);
	}

	@Test
	void givenTheChristmasBanner_whenV91Runs_thenOnlyItsTextChanges() {
		String noel = "link = '/me/pro/?voucher=NOEL69K'";
		String others = "select string_agg(b::text, '|' order by id) from " + banners + " b where link is distinct from"
				+ " '/me/pro/?voucher=NOEL69K'";
		String settings = "select audiences::text || starts_at || ends_at || active from " + banners + " where " + noel;
		String othersBefore = jdbc.queryForObject(others, String.class);
		String settingsBefore = jdbc.queryForObject(settings, String.class);

		migrate("91");

		assertThat(jdbc.queryForObject("select text_vi from " + banners + " where " + noel, String.class))
			.contains("59.000đ", "109.000đ", "từ 01/01/2027 là 149.000đ");
		assertThat(jdbc.queryForObject("select text_en from " + banners + " where " + noel, String.class))
			.contains("59,000đ", "149,000đ from Jan 1, 2027");
		assertThat(jdbc.queryForObject(settings, String.class)).as("audience and dates").isEqualTo(settingsBefore);
		assertThat(jdbc.queryForObject(others, String.class)).as("other banners").isEqualTo(othersBefore);
	}

	/** Every plan on sale at {@code at} with its price, read the way the application reads it. */
	private Map<String, Integer> sold(Instant at) {
		HikariDataSource main = (HikariDataSource) dataSource;
		String url = main.getJdbcUrl();
		DriverManagerDataSource inSchema = new DriverManagerDataSource(
				url + (url.contains("?") ? "&" : "?") + "currentSchema=" + schema, main.getUsername(), main.getPassword());
		List<Plan> all = new PaymentRepository(JdbcClient.create(inSchema)).plans(at);
		return all.stream()
			.filter(plan -> plan.onSale(at))
			.collect(Collectors.toMap(Plan::code, Plan::priceVnd, (a, b) -> a, TreeMap::new));
	}

	/**
	 * The same without {@code available_until}, a column the release before V91 does not know (notebooks and the course
	 * open by their flag, so their first day of sale is not read).
	 */
	private Map<String, Integer> asThePreviousReleaseReads(Instant at) {
		Timestamp now = Timestamp.from(at);
		Map<String, Integer> prices = new TreeMap<>();
		jdbc.query("select code, case when next_price_from <= ? then next_price_vnd else price_vnd end as price from " + plans
				+ " where active and (available_from is null or available_from <= ? or code like 'NB_%'"
				+ " or course is not null)", rs -> {
					prices.put(rs.getString("code"), rs.getInt("price"));
				}, now, now);
		return prices;
	}

	private void migrate(String target) {
		Flyway.configure()
			.dataSource(dataSource)
			.schemas(schema)
			.createSchemas(true)
			.target(target)
			.locations("classpath:db/migration")
			.load()
			.migrate();
	}

}
