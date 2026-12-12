package com.vinhnq.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.user.domain.AppUser;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicLong;
import javax.sql.DataSource;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.RequestBuilder;

/**
 * Not a test: a repeatable micro-benchmark of the hot reads (in-process through the whole filter chain, local
 * Postgres), with the number of SQL statements per request. Run on demand:
 * {@code ./mvnw test -Dtest.excludedGroups= -Dtest=HotPathBench -Dbench=true}; numbers go to the log ("BENCH").
 */
@Tag("bench")
@Slf4j
@Import(HotPathBench.CountingDataSource.class)
@org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "bench", matches = "true")
class HotPathBench extends IntegrationTestSupport {

	static final AtomicLong STATEMENTS = new AtomicLong();

	/** When set, the SQL of each statement is collected (to see what one request runs). */
	static volatile java.util.List<String> capture;

	@Test
	void bench() throws Exception {
		AppUser member = existingUser();
		run("GET /api/menu (guest)", get("/api/menu"));
		run("GET /api/menu (member)", get("/api/menu").with(signedInAs(member)));
		run("GET /api/features/launched", get("/api/features/launched"));
		run("GET /api/pro/plans", get("/api/pro/plans"));
		run("GET /api/pro/status (member)", get("/api/pro/status").with(signedInAs(member)));
		run("GET /api/me (member)", get("/api/me").with(signedInAs(member)));
		if (Boolean.getBoolean("bench.sql")) {
			capture = new java.util.concurrent.CopyOnWriteArrayList<>();
			mvc.perform(get("/api/pro/status").with(signedInAs(member)));
			capture.forEach(sql -> log.info("BENCH-SQL {}", sql.length() > 220 ? sql.substring(0, 220) : sql));
			capture = null;
		}
	}

	private void run(String name, RequestBuilder request) throws Exception {
		for (int i = 0; i < 50; i++) {
			mvc.perform(request).andExpect(status().isOk());
		}
		int n = 300;
		long[] micros = new long[n];
		long before = STATEMENTS.get();
		for (int i = 0; i < n; i++) {
			long t = System.nanoTime();
			mvc.perform(request).andExpect(status().isOk());
			micros[i] = (System.nanoTime() - t) / 1000;
		}
		double perRequest = (STATEMENTS.get() - before) / (double) n;
		Arrays.sort(micros);
		log.info(String.format("BENCH %-30s p50=%6d us  p95=%6d us  sql/request=%.1f", name, micros[n / 2],
				micros[n * 95 / 100], perRequest));
	}

	/** Counts statements prepared / created on every pooled connection. */
	@TestConfiguration(proxyBeanMethods = false)
	static class CountingDataSource {

		@Bean
		static BeanPostProcessor countStatements() {
			return new BeanPostProcessor() {
				@Override
				public Object postProcessAfterInitialization(Object bean, String name) {
					if (!(bean instanceof DataSource ds) || !"dataSource".equals(name)) {
						return bean;
					}
					return Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { DataSource.class },
							(p, m, args) -> {
								Object result = m.invoke(ds, args);
								if (result instanceof Connection c) {
									return connection(c);
								}
								return result;
							});
				}
			};
		}

		static Connection connection(Connection c) {
			return (Connection) Proxy.newProxyInstance(CountingDataSource.class.getClassLoader(),
					new Class<?>[] { Connection.class }, (p, m, args) -> {
						if (m.getName().equals("prepareStatement") || m.getName().equals("createStatement")
								|| m.getName().equals("prepareCall")) {
							STATEMENTS.incrementAndGet();
							java.util.List<String> sink = capture;
							if (sink != null && args != null && args.length > 0 && args[0] instanceof String sql) {
								sink.add(sql.replaceAll("\\s+", " "));
							}
						}
						try {
							return m.invoke(c, args);
						}
						catch (java.lang.reflect.InvocationTargetException e) {
							throw e.getCause();
						}
					});
		}

	}

}
