package com.vinhnq.api.access.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V101 orders the menu by learning steps; it must also hold on the menu as an admin arranged it on prod. */
class FiveEntryMenuMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	private final String schema = "menu5_" + System.nanoTime();

	private final String table = schema + ".menu_item";

	@AfterEach
	void dropSchema() {
		jdbc.execute("drop schema if exists " + schema + " cascade");
	}

	@Test
	void givenTheMenuAsAnAdminArrangedIt_whenMigratingToV101_thenFiveMainEntriesInLearningOrderAndNoRowIsDeleted() {
		migrate("100");
		jdbc.update("update " + table + " set visible = true, sort_order = 50 where key = 'notebook'");
		jdbc.update("update " + table + " set visible = true, sort_order = 100 where key = 'resources'");
		int before = keys("true").size();

		migrate("101");

		assertThat(keys("group_key = 'main' and visible")).containsExactly("roadmap", "exercises", "interview", "posts",
				"pro");
		assertThat(jdbc.queryForList("select label_vi || '/' || label_en from " + table
				+ " where group_key = 'main' and visible order by sort_order", String.class))
			.containsExactly("Học/Learn", "Luyện tập/Practice", "Phỏng vấn/Interview", "Thư viện/Library",
					"Gói Pro/Pro plans");
		assertThat(keys("true")).hasSize(before);
	}

	@Test
	void givenALabelAnAdminChose_whenMigratingToV101_thenThatLabelStays() {
		migrate("100");
		jdbc.update("update " + table + " set label_vi = 'Đọc' where key = 'posts'");

		migrate("101");

		assertThat(jdbc.queryForObject("select label_vi from " + table + " where key = 'posts'", String.class))
			.isEqualTo("Đọc");
	}

	@Test
	void givenTheMenuOfV101_whenMigratingToV102_thenTheRoadmapLabelAndTheCourseEntryAreBack() {
		migrate("101");

		migrate("102");

		assertThat(keys("group_key = 'main' and visible")).containsExactly("roadmap", "exercises", "interview", "course",
				"posts", "pro");
		assertThat(jdbc.queryForObject("select label_vi || '/' || label_en from " + table + " where key = 'roadmap'",
				String.class))
			.isEqualTo("Lộ trình/Roadmap");
	}

	@Test
	void givenAnAdminAlreadyShowedTheCourseEntry_whenMigratingToV102_thenItsPlaceStays() {
		migrate("101");
		jdbc.update("update " + table + " set visible = true, sort_order = 45 where key = 'course'");

		migrate("102");

		assertThat(jdbc.queryForObject("select sort_order from " + table + " where key = 'course'", Integer.class))
			.isEqualTo(45);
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
