package com.vinhnq.api.access.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V88 shortens the menu, but only where the row is still the seeded one. */
class SimplerMenuMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	private final String schema = "menu_" + System.nanoTime();

	private final String table = schema + ".menu_item";

	@AfterEach
	void dropSchema() {
		jdbc.execute("drop schema if exists " + schema + " cascade");
	}

	@Test
	void givenTheSeededMenu_whenMigratingToV88_thenSixMainEntriesShowAndNoRowIsDeleted() {
		migrate("85");
		List<String> before = keys("true");

		migrate("88");

		assertThat(keys("group_key = 'main' and visible")).containsExactly("roadmap", "interview", "posts", "exercises",
				"level-test", "pro");
		assertThat(keys("group_key = 'mine' and visible")).containsExactly("progress", "plan", "saved", "boards",
				"projects");
		assertThat(keys("true")).containsAll(before);
		assertThat(jdbc.queryForObject("select label_vi || ' ' || path from " + table + " where key = 'exercises'",
				String.class))
			.isEqualTo("Luyện tập /practice/");
	}

	@Test
	void givenRowsAnAdminEdited_whenMigratingToV88_thenThoseRowsAreUntouchedAndProGoesLast() {
		migrate("85");
		jdbc.update("update " + table + " set badge = 'NEW' where key = 'notebook'");
		jdbc.update("update " + table + " set audience = 'MEMBER' where key = 'leaderboard'");
		jdbc.update("update " + table + " set sort_order = 300 where key = 'level-test'");
		jdbc.update("update " + table + " set visible = false where key = 'exercises'");
		String edited = "select string_agg(m::text, '|' order by key) from " + table
				+ " m where key in ('notebook', 'leaderboard', 'level-test', 'exercises')";
		String before = jdbc.queryForObject(edited, String.class);

		migrate("88");

		assertThat(jdbc.queryForObject(edited, String.class)).isEqualTo(before);
		assertThat(keys("group_key = 'main' and visible")).containsExactly("roadmap", "interview", "posts", "notebook",
				"level-test", "pro");
	}

	private List<String> keys(String where) {
		return jdbc.queryForList("select key from " + table + " where " + where + " order by group_key, sort_order, key",
				String.class);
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
