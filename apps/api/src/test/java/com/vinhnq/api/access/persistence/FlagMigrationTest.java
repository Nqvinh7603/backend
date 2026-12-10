package com.vinhnq.api.access.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V53 keeps today's behaviour: a Max already launched by the old switch stays launched. */
class FlagMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	@Test
	void givenMaxLaunchedOnV52_whenMigratingToV53_thenTheFlagIsOpenToEveryone() {
		String schema = "flags_" + System.nanoTime();
		String s = schema + ".";
		flyway(schema, "52").migrate();
		jdbc.update("update " + s + "pro_max_launch set enabled = true");

		flyway(schema, "53").migrate();

		assertThat(jdbc.queryForList("select key || '=' || audience from " + s + "feature_flag order by key",
				String.class))
			.containsExactly("incident_labs=OWNER", "level_test=STAFF", "notebook=OWNER", "pro_max=EVERYONE",
					"review_pr=OWNER");
		assertThat(jdbc.queryForList("select permission_key from " + s + "role_permission rp join " + s
				+ "role r on r.id = rp.role_id where r.key = 'OWNER' and permission_key in ('features.manage', "
				+ "'menu.manage') order by 1", String.class))
			.containsExactly("features.manage", "menu.manage");
		jdbc.execute("drop schema " + schema + " cascade");
	}

	private Flyway flyway(String schema, String target) {
		return Flyway.configure()
			.dataSource(dataSource)
			.schemas(schema)
			.createSchemas(true)
			.target(target)
			.locations("classpath:db/migration")
			.load();
	}

}
