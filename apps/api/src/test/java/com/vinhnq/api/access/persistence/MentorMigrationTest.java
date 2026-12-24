package com.vinhnq.api.access.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.IntegrationTestSupport;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

/** V92: the feedback table takes mentor requests and the main menu gets Mentor 1:1 in last place. */
class MentorMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	private final String schema = "mentor_" + System.nanoTime();

	@AfterEach
	void dropSchema() {
		jdbc.execute("drop schema if exists " + schema + " cascade");
	}

	@Test
	void givenTheMenuAfterV88_whenMigratingToV92_thenMentorComesRightAfterProAndNothingElseMoves() {
		migrate("90");
		String before = others();

		migrate("92");

		assertThat(shownMain()).containsExactly("roadmap", "interview", "posts", "exercises", "level-test", "pro",
				"mentor");
		assertThat(others()).isEqualTo(before);
		assertThat(jdbc.queryForObject(
				"select label_vi || '|' || label_en || '|' || path || '|' || badge || '|' || audience from " + schema
						+ ".menu_item where key = 'mentor'",
				String.class))
			.isEqualTo("Mentor 1:1|Mentor 1:1|/mentor/|NEW|EVERYONE");
	}

	@Test
	void givenAnOrderTheAdminChose_whenMigratingToV92_thenMentorStillFollowsPro() {
		migrate("90");
		jdbc.update("update " + schema + ".menu_item set sort_order = 300 where key = 'interview'");
		jdbc.update("update " + schema + ".menu_item set sort_order = 20 where key = 'pro'");

		migrate("92");

		assertThat(shownMain()).startsWith("roadmap", "pro", "mentor").endsWith("interview");
	}

	@Test
	void givenOldReports_whenMigratingToV92_thenTheyStayAndOnlyTheThreeKindsAreAccepted() {
		migrate("90");
		report("BUG");
		assertThatThrownBy(() -> report("MENTOR")).isInstanceOf(DataIntegrityViolationException.class);

		migrate("92");
		report("MENTOR");
		report("FEEDBACK");

		assertThat(jdbc.queryForList("select kind from " + schema + ".bug_report order by id", String.class))
			.containsExactly("BUG", "MENTOR", "FEEDBACK");
		assertThatThrownBy(() -> report("OTHER")).isInstanceOf(DataIntegrityViolationException.class);
	}

	private void report(String kind) {
		jdbc.update("insert into " + schema + ".bug_report (kind, message, ip_hash) values (?, 'Một nội dung đủ dài', ?)",
				kind, "0".repeat(64));
	}

	private List<String> shownMain() {
		return jdbc.queryForList("select key from " + schema
				+ ".menu_item where group_key = 'main' and visible order by sort_order, key", String.class);
	}

	private String others() {
		return jdbc.queryForObject("select string_agg(m::text, '|' order by key) from " + schema
				+ ".menu_item m where key <> 'mentor'", String.class);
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
