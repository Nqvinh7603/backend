package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import miniwallet.wallet.outbox.EventPublisher;
import miniwallet.wallet.outbox.OutboxEvent;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;

/** App thật + PostgreSQL + Redis. Relay theo lịch tắt để test tự gọi relayBatch; publisher thật được thay bằng bản ghi lại. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "miniwallet.outbox.scheduler.enabled=false")
@Import({ AcceptanceContainers.class, AcceptanceTestBase.Recording.class })
abstract class AcceptanceTestBase {

	@TestConfiguration(proxyBeanMethods = false)
	static class Recording {

		@Bean
		@Primary
		RecordingPublisher recordingPublisher() {
			return new RecordingPublisher();
		}
	}

	static class RecordingPublisher implements EventPublisher {

		final ConcurrentLinkedQueue<OutboxEvent> events = new ConcurrentLinkedQueue<>();

		@Override
		public void publish(OutboxEvent event) {
			events.add(event);
		}
	}

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	Api api;

	@BeforeEach
	void setUpApi() {
		api = new Api(port);
	}

	long open(String owner, String opening) {
		Api.Response response = api.post("/accounts", Map.of("owner", owner, "openingBalance", opening));
		assertThat(response.status()).as("POST /accounts").isEqualTo(201);
		return response.body().path("id").asLong();
	}

	BigDecimal balance(long id) {
		Api.Response response = api.get("/accounts/" + id + "/balance");
		assertThat(response.status()).isEqualTo(200);
		return new BigDecimal(response.text("balance"));
	}

	BigDecimal dbBalance(long id) {
		return jdbc.queryForObject("select balance from account where id = ?", BigDecimal.class, id);
	}

	Api.Response transfer(long from, long to, String amount, String... headers) {
		return api.post("/transfers", Map.of("fromAccountId", from, "toAccountId", to, "amount", amount), headers);
	}

	static <T> List<T> runTogether(List<Callable<T>> calls) throws Exception {
		CountDownLatch start = new CountDownLatch(1);
		try (ExecutorService pool = Executors.newFixedThreadPool(calls.size())) {
			List<Future<T>> futures = new ArrayList<>();
			for (Callable<T> call : calls) {
				futures.add(pool.submit(() -> {
					start.await();
					return call.call();
				}));
			}
			start.countDown();
			List<T> results = new ArrayList<>();
			for (Future<T> future : futures) {
				results.add(future.get());
			}
			return results;
		}
	}
}
