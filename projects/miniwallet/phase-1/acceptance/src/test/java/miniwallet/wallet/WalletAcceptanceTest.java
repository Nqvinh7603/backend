package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * Phase 1 "done": các API mở tài khoản, số dư, chuyển tiền, lịch sử chạy đúng trên PostgreSQL thật, kể cả khi nhiều request cùng lúc.
 * Labs: thiet-ke-rest-api-spring-boot, transaction-isolation-locking, optimistic-va-pessimistic-locking, database-phan-3.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(AcceptanceContainers.class)
class WalletAcceptanceTest {

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	Api api;

	@BeforeEach
	void setUp() {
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

	Api.Response transfer(long from, long to, String amount) {
		return api.post("/transfers", Map.of("fromAccountId", from, "toAccountId", to, "amount", amount));
	}

	@Test
	void openAccountAndReadBalance() {
		Api.Response created = api.post("/accounts", Map.of("owner", "alice", "openingBalance", "1000.00"));
		assertThat(created.status()).isEqualTo(201);
		assertThat(created.text("owner")).isEqualTo("alice");
		Api.Response balance = api.get("/accounts/" + created.body().path("id").asLong() + "/balance");
		assertThat(balance.status()).isEqualTo(200);
		assertThat(balance.text("balance")).isEqualTo("1000.00");
		assertThat(balance.text("currency")).isEqualTo("VND");
	}

	@Test
	void transferMovesMoneyAndWritesTwoLedgerEntries() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		Api.Response response = transfer(a, b, "300.00");
		assertThat(response.status()).isEqualTo(201);
		assertThat(response.text("status")).isEqualTo("COMPLETED");
		long transferId = response.body().path("transferId").asLong();
		assertThat(balance(a)).isEqualByComparingTo("700.00");
		assertThat(balance(b)).isEqualByComparingTo("300.00");
		assertThat(jdbc.queryForObject("select count(*) from ledger_entry where transfer_id = ?", Long.class, transferId)).isEqualTo(2);
		assertThat(jdbc.queryForObject("select sum(amount) from ledger_entry where transfer_id = ?", BigDecimal.class, transferId)).isEqualByComparingTo("0");
	}

	@Test
	void errorsAreProblemDetailsWithACode() {
		long a = open("alice", "100.00");
		long b = open("bob", "0");

		Api.Response insufficient = transfer(a, b, "500.00");
		assertThat(insufficient.status()).isEqualTo(422);
		assertThat(insufficient.header("Content-Type")).startsWith("application/problem+json");
		assertThat(insufficient.text("code")).isEqualTo("INSUFFICIENT_FUNDS");

		assertThat(transfer(a, 999_999_999L, "1.00").text("code")).isEqualTo("ACCOUNT_NOT_FOUND");
		assertThat(transfer(a, 999_999_999L, "1.00").status()).isEqualTo(404);
		assertThat(api.get("/accounts/999999999/balance").status()).isEqualTo(404);
		assertThat(transfer(a, a, "1.00").text("code")).isEqualTo("SAME_ACCOUNT");

		Api.Response negative = transfer(a, b, "-5.00");
		assertThat(negative.status()).isEqualTo(400);
		assertThat(negative.text("code")).isEqualTo("VALIDATION_FAILED");

		assertThat(balance(a)).isEqualByComparingTo("100.00");
		assertThat(balance(b)).isEqualByComparingTo("0");
	}

	@Test
	void concurrentTransfersNeitherLoseUpdatesNorDeadlock() throws Exception {
		long a = open("alice", "1000.00");
		long b = open("bob", "1000.00");
		List<Callable<Integer>> calls = new ArrayList<>();
		for (int i = 0; i < 30; i++) {
			calls.add(() -> transfer(a, b, "10.00").status());
		}
		for (int i = 0; i < 10; i++) {
			calls.add(() -> transfer(b, a, "10.00").status());
		}
		assertThat(runTogether(calls)).containsOnly(201);
		assertThat(balance(a)).isEqualByComparingTo("800.00");
		assertThat(balance(b)).isEqualByComparingTo("1200.00");
	}

	@Test
	void concurrentTransfersNeverOverdraw() throws Exception {
		long a = open("alice", "100.00");
		long b = open("bob", "0");
		List<Callable<Integer>> calls = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			calls.add(() -> transfer(a, b, "10.00").status());
		}
		List<Integer> statuses = runTogether(calls);
		assertThat(statuses.stream().filter(s -> s == 201)).hasSize(10);
		assertThat(statuses.stream().filter(s -> s == 422)).hasSize(10);
		assertThat(balance(a)).isEqualByComparingTo("0");
		assertThat(balance(b)).isEqualByComparingTo("100.00");
	}

	@Test
	void historyIsNewestFirstAndPagedByCursor() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		for (int i = 1; i <= 25; i++) {
			assertThat(transfer(a, b, i + ".00").status()).isEqualTo(201);
		}
		Set<Long> seen = new HashSet<>();
		List<Integer> pageSizes = new ArrayList<>();
		String cursor = null;
		long previous = Long.MAX_VALUE;
		do {
			Api.Response page = api.get("/accounts/" + a + "/transactions?limit=10" + (cursor == null ? "" : "&cursor=" + cursor));
			assertThat(page.status()).isEqualTo(200);
			JsonNode items = page.body().path("items");
			pageSizes.add(items.size());
			for (JsonNode item : items) {
				long id = item.path("entryId").asLong();
				assertThat(id).as("newest first").isLessThan(previous);
				previous = id;
				assertThat(seen.add(id)).as("no duplicates across pages").isTrue();
			}
			cursor = page.text("nextCursor");
		} while (cursor != null);
		assertThat(pageSizes).containsExactly(10, 10, 5);
		assertThat(seen).hasSize(25);
	}

	@Test
	void historyQueryHasACompositeIndex() {
		List<String> indexes = jdbc.queryForList("select indexdef from pg_indexes where tablename = 'ledger_entry'", String.class);
		assertThat(indexes).as("an index on ledger_entry (account_id, id ...)").anyMatch(def -> def.replace(" DESC", "").contains("(account_id, id)"));
	}

	private static <T> List<T> runTogether(List<Callable<T>> calls) throws Exception {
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
