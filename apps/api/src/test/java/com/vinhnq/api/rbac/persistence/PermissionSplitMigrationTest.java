package com.vinhnq.api.rbac.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** V57 splits coarse permissions: every role keeps exactly what it could do before. */
class PermissionSplitMigrationTest extends IntegrationTestSupport {

	@Autowired
	DataSource dataSource;

	@Test
	void givenACustomRoleOnV56_whenMigratingToV57_thenItGetsTheSplitPermissionsAndNothingOwnerOnly() {
		String schema = "split_" + System.nanoTime();
		String s = schema + ".";
		flyway(schema, "56").migrate();
		jdbc.update("insert into " + s + "role (key, name, rank) values ('SUPPORT', 'Support', 30)");
		jdbc.update("insert into " + s + "role_permission (role_id, permission_key) select id, p from " + s
				+ "role, unnest(array['users.read', 'members.approve']) p where key = 'SUPPORT'");

		flyway(schema, "57").migrate();

		assertThat(jdbc.queryForList("select permission_key from " + s + "role_permission rp join " + s
				+ "role r on r.id = rp.role_id where r.key = 'SUPPORT' order by 1", String.class))
			.containsExactly("analytics.read", "members.approve", "orders.view", "plans.manage", "users.read");
		assertThat(jdbc.queryForList("select permission_key from " + s + "role_permission rp join " + s
				+ "role r on r.id = rp.role_id where r.key = 'MODERATOR' order by 1", String.class))
			.containsExactly("comments.moderate", "contributions.review");
		assertThat(jdbc.queryForObject("select count(*) from " + s + "role_permission rp join " + s
				+ "role r on r.id = rp.role_id where rp.permission_key in ('users.detail', 'users.impersonate') "
				+ "and r.key <> 'OWNER'", Long.class)).isZero();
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
