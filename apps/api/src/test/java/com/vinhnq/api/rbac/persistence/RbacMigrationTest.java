package com.vinhnq.api.rbac.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V5 must keep every existing user's role (and every invite's role) when moving from the enum column to role_id. */
class RbacMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	@Test
	void givenUsersAndInvitesOnV4_whenMigratingToV5_thenEachKeepsItsRole() {
		String schema = "migration_" + System.nanoTime();
		flyway(schema, "4").migrate();
		String s = schema + ".";
		jdbc.update("insert into " + s + "app_user (google_sub, email, name, role) values "
				+ "('o', 'o@x.com', 'O', 'OWNER'), ('a', 'a@x.com', 'A', 'ADMIN'), ('e', 'e@x.com', 'E', 'EDITOR'), "
				+ "('m', 'm@x.com', 'M', 'MEMBER')");
		jdbc.update("insert into " + s + "invite (id, email, role, token_hash, invited_by, expires_at) "
				+ "select gen_random_uuid(), 'i@x.com', 'EDITOR', repeat('a', 64), id, now() + interval '1 day' from "
				+ s + "app_user where email = 'o@x.com'");

		flyway(schema, "5").migrate();

		List<Map<String, Object>> rows = jdbc.queryForList("select u.email, r.key from " + s + "app_user u join " + s
				+ "role r on r.id = u.role_id order by u.email");
		assertThat(rows).extracting(r -> r.get("email") + "=" + r.get("key"))
			.containsExactly("a@x.com=ADMIN", "e@x.com=EDITOR", "m@x.com=MEMBER", "o@x.com=OWNER");
		assertThat(jdbc.queryForObject("select r.key from " + s + "invite i join " + s + "role r on r.id = i.role_id",
				String.class)).isEqualTo("EDITOR");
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
