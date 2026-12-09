package com.vinhnq.api;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.boot.flyway.autoconfigure.FlywayConnectionDetails;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Postgres for tests: ONE container per test JVM (each surefire fork has its own), started on first use and shared by
 * every Spring test context of that JVM. Each context still gets a fresh, empty database of its own (Flyway migrates
 * it), exactly as when every context started its own container, so no test sees rows from another context.
 * <p>
 * Durability is off (data on tmpfs, no fsync, async commit): a test database never survives a crash anyway, and on the
 * CI disk every commit used to wait for an fsync. Nothing else about Postgres changes (same image, same SQL semantics).
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

	private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(
			DockerImageName.parse("postgres:16-alpine"))
		// ~8 databases of a few MB each per fork; the cap keeps a runaway test from eating the 3.3 GB build box.
		.withTmpFs(Map.of("/var/lib/postgresql/data", "rw,size=512m"))
		.withCommand("postgres", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off");

	private static final AtomicInteger DATABASES = new AtomicInteger();

	/** Spring contexts still using the container; the last one to close stops it. */
	private static int openContexts;

	/** A new database on the shared container, one per Spring context that imports this configuration. */
	@Bean
	TestDatabase testDatabase() {
		synchronized (POSTGRES) {
			if (!POSTGRES.isRunning()) {
				POSTGRES.start();
			}
			openContexts++;
		}
		String name = "ctx" + DATABASES.incrementAndGet();
		try (Connection admin = DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(),
				POSTGRES.getPassword()); Statement sql = admin.createStatement()) {
			sql.execute("create database " + name);
		}
		catch (SQLException e) {
			throw new IllegalStateException("could not create test database " + name, e);
		}
		String url = "jdbc:postgresql://" + POSTGRES.getHost() + ":"
				+ POSTGRES.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT) + "/" + name;
		return new TestDatabase(url, POSTGRES.getUsername(), POSTGRES.getPassword());
	}

	@Bean
	JdbcConnectionDetails jdbcConnectionDetails(TestDatabase db) {
		return new JdbcConnectionDetails() {
			@Override
			public String getJdbcUrl() {
				return db.url();
			}

			@Override
			public String getUsername() {
				return db.username();
			}

			@Override
			public String getPassword() {
				return db.password();
			}
		};
	}

	@Bean
	FlywayConnectionDetails flywayConnectionDetails(TestDatabase db) {
		return new FlywayConnectionDetails() {
			@Override
			public String getJdbcUrl() {
				return db.url();
			}

			@Override
			public String getUsername() {
				return db.username();
			}

			@Override
			public String getPassword() {
				return db.password();
			}
		};
	}

	/**
	 * Closed by Spring after the context's DataSource (which depends on it), so shutdown work that still needs the
	 * database (Modulith's event registry) runs first. Stopping the container only after the last context also covers
	 * runs with Ryuk disabled; a JVM shutdown hook would race the contexts' own shutdown and stall every fork.
	 */
	public record TestDatabase(String url, String username, String password) implements AutoCloseable {

		@Override
		public void close() {
			synchronized (POSTGRES) {
				if (--openContexts == 0) {
					POSTGRES.stop();
				}
			}
		}

	}

}
