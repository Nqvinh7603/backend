package com.vinhnq.api.pro.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V58 renames the DevOps notebook plan and leaves its code, notebook id and price alone. */
class NotebookRenameMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	@Test
	void givenTheDockerDevopsPlanOnV57_whenMigratingToV58_thenOnlyItsNamesChange() {
		String schema = "nb_rename_" + System.nanoTime();
		String s = schema + ".";
		flyway(schema, "57").migrate();

		flyway(schema, "58").migrate();

		assertThat(jdbc.queryForList("select code || '|' || name_vi || '|' || name_en || '|' || notebook || '|' || price_vnd"
				+ " from " + s + "pro_plan where notebook in ('docker-devops', 'database') order by code", String.class))
			.containsExactly("NB_DATABASE|Sổ tay Database|Database notebook|database|49000",
					"NB_DOCKER_DEVOPS|Sổ tay DevOps|DevOps notebook|docker-devops|39000");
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
