package miniwallet.bnpl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.quartz.CronTrigger;
import org.quartz.JobKey;
import org.quartz.Scheduler;
import org.quartz.Trigger;
import org.quartz.TriggerKey;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * Phase 6 "done": lịch trả góp đúng đến từng đồng và từng ngày (giờ Việt Nam), hạn mức không vượt khi mua đồng thời,
 * job thu kỳ đến hạn chạy hai lần cùng lúc vẫn trừ đúng một lần.
 * Labs: wrapper-bigdecimal-va-string, datetime-timezone-cho-backend, lap-lich-job-phan-tan-quartz-cluster.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(AcceptanceContainers.class)
class BnplAcceptanceTest {

	static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	CollectionService collection;

	@Autowired
	Scheduler scheduler;

	Api api;

	@BeforeEach
	void setUp() {
		api = new Api(port);
	}

	long customer(long walletBalance, long creditLimit) {
		Api.Response wallet = api.post("/wallet-accounts", Map.of("balance", walletBalance));
		assertThat(wallet.status()).as("POST /wallet-accounts").isEqualTo(201);
		long id = wallet.body().path("id").asLong();
		assertThat(api.post("/credit-lines", Map.of("accountId", id, "limit", creditLimit)).status()).as("POST /credit-lines").isEqualTo(201);
		return id;
	}

	Api.Response purchase(long account, long amount, int installments, String purchasedAt) {
		Map<String, Object> body = new HashMap<>(Map.of("accountId", account, "amount", amount, "installments", installments));
		if (purchasedAt != null) {
			body.put("purchasedAt", purchasedAt);
		}
		return api.post("/purchases", body);
	}

	long available(long account) {
		return api.get("/credit-lines/" + account).body().path("available").asLong();
	}

	long walletBalance(long account) {
		return jdbc.queryForObject("select balance from wallet_account where id = ?", Long.class, account);
	}

	String status(long installmentId) {
		return jdbc.queryForObject("select status from installment where id = ?", String.class, installmentId);
	}

	@Test
	void splitKeepsEveryDongAndTheLastInstallmentTakesTheRemainder() {
		assertThat(Installments.split(1_000_000, 3)).containsExactly(333_333, 333_333, 333_334);
		assertThat(Installments.split(100, 4)).containsExactly(25, 25, 25, 25);
		for (long total : new long[] { 999_999, 1_000_001, 12_345_678, 7 }) {
			for (int n = 2; n <= 7; n++) {
				long[] parts = Installments.split(total, n);
				assertThat(java.util.Arrays.stream(parts).sum()).as("%d / %d", total, n).isEqualTo(total);
				assertThat(parts[n - 1] - parts[0]).isBetween(0L, (long) n - 1);
			}
		}
	}

	@Test
	void dueDatesFollowTheVietnameseCalendarAndClampToMonthEnd() {
		long account = customer(0, 10_000_000);
		// 2026-01-30 18:00 UTC = 2026-01-31 01:00 giờ Việt Nam: ngày mua là 31/01, không phải 30/01.
		Api.Response created = purchase(account, 1_000_000, 3, "2026-01-30T18:00:00Z");
		assertThat(created.status()).isEqualTo(201);
		List<String> dates = new ArrayList<>();
		List<Long> amounts = new ArrayList<>();
		for (JsonNode installment : created.body().path("installments")) {
			dates.add(installment.path("dueDate").asString());
			amounts.add(installment.path("amount").asLong());
			assertThat(installment.path("status").asString()).isEqualTo("DUE");
		}
		assertThat(amounts).containsExactly(333_333L, 333_333L, 333_334L);
		assertThat(dates).containsExactly("2026-02-28", "2026-03-31", "2026-04-30");
	}

	@Test
	void creditLimitIsNeverExceededEvenUnderConcurrentPurchases() throws Exception {
		long account = customer(0, 1_000_000);
		assertThat(purchase(account, 600_000, 3, null).status()).isEqualTo(201);
		Api.Response over = purchase(account, 500_000, 2, null);
		assertThat(over.status()).isEqualTo(422);
		assertThat(over.text("code")).isEqualTo("CREDIT_LIMIT_EXCEEDED");
		assertThat(available(account)).isEqualTo(400_000);

		long fresh = customer(0, 1_000_000);
		List<Callable<Integer>> calls = new ArrayList<>();
		for (int i = 0; i < 10; i++) {
			calls.add(() -> purchase(fresh, 300_000, 3, null).status());
		}
		List<Integer> statuses = runTogether(calls);
		assertThat(statuses.stream().filter(s -> s == 201)).hasSize(3);
		assertThat(statuses.stream().filter(s -> s == 422)).hasSize(7);
		assertThat(available(fresh)).isEqualTo(100_000);
	}

	@Test
	void twoConcurrentCollectionRunsDebitEachInstallmentOnce() throws Exception {
		long account = customer(1_000_000, 5_000_000);
		JsonNode installments = purchase(account, 900_000, 3, "2026-03-10T03:00:00Z").body().path("installments");
		long first = installments.get(0).path("id").asLong();
		LocalDate due = LocalDate.parse(installments.get(0).path("dueDate").asString());
		assertThat(due).isEqualTo(LocalDate.of(2026, 4, 10));

		runTogether(List.of(() -> collection.collectDue(due), () -> collection.collectDue(due)));
		collection.collectDue(due);

		assertThat(walletBalance(account)).isEqualTo(700_000);
		assertThat(jdbc.queryForObject("select count(*) from wallet_debit where account_id = ?", Long.class, account)).isEqualTo(1);
		assertThat(status(first)).isEqualTo("PAID");
		assertThat(status(installments.get(1).path("id").asLong())).isEqualTo("DUE");
		assertThat(available(account)).as("a paid installment frees its credit").isEqualTo(5_000_000 - 600_000);
	}

	@Test
	void notEnoughMoneyKeepsTheInstallmentOpenThenOverdueThenPaid() {
		long account = customer(100_000, 5_000_000);
		JsonNode installments = purchase(account, 600_000, 2, "2026-05-05T03:00:00Z").body().path("installments");
		long first = installments.get(0).path("id").asLong();
		LocalDate due = LocalDate.of(2026, 6, 5);

		collection.collectDue(due);
		assertThat(status(first)).isEqualTo("DUE");
		assertThat(walletBalance(account)).isEqualTo(100_000);

		collection.collectDue(due.plusDays(1));
		assertThat(status(first)).isEqualTo("OVERDUE");

		jdbc.update("update wallet_account set balance = balance + 500000 where id = ?", account);
		collection.collectDue(due.plusDays(2));
		assertThat(status(first)).isEqualTo("PAID");
		assertThat(walletBalance(account)).isEqualTo(300_000);
		assertThat(jdbc.queryForObject("select count(*) from wallet_debit where account_id = ?", Long.class, account)).isEqualTo(1);
	}

	@Test
	void theJobRunsAt0005VietnamTimeAndNeverOverlaps() throws Exception {
		Trigger trigger = scheduler.getTrigger(TriggerKey.triggerKey("collectDueInstallments"));
		assertThat(trigger).as("a Quartz trigger named collectDueInstallments").isInstanceOf(CronTrigger.class);
		CronTrigger cron = (CronTrigger) trigger;
		assertThat(cron.getTimeZone().toZoneId()).isEqualTo(VN);
		ZonedDateTime next = cron.getFireTimeAfter(java.util.Date.from(Instant.parse("2026-11-28T00:00:00Z"))).toInstant().atZone(VN);
		assertThat(next.toLocalTime().toString()).isEqualTo("00:05");
		assertThat(scheduler.getJobDetail(JobKey.jobKey("collectDueInstallments")).isConcurrentExecutionDisallowed()).isTrue();
	}

	@Test
	void triggeringTheJobCollectsWhatIsDueToday() throws Exception {
		long account = customer(1_000_000, 5_000_000);
		String monthAgo = ZonedDateTime.now(VN).minusMonths(1).withHour(12).toInstant().toString();
		long first = purchase(account, 200_000, 2, monthAgo).body().path("installments").get(0).path("id").asLong();
		scheduler.triggerJob(JobKey.jobKey("collectDueInstallments"));
		await().atMost(Duration.ofSeconds(20)).untilAsserted(() -> assertThat(status(first)).isEqualTo("PAID"));
		assertThat(walletBalance(account)).isEqualTo(900_000);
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
