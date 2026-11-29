package miniwallet.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;
import miniwallet.core.fee.Tier;
import org.junit.jupiter.api.Test;

/** Labs: race-condition-volatile-deadlock, executorservice-va-virtual-thread. */
class ConcurrencyAcceptanceTest {

	@Test
	void sixteenThreadsKeepTheTotal() throws Exception {
		TransferService wallet = new TransferService();
		for (int i = 0; i < 10; i++) {
			wallet.open("acc-" + i, Tier.VIP, Money.vnd(1_000_000));
		}
		Money before = wallet.total();
		runInParallel(16, 20_000, () -> {
			int from = ThreadLocalRandom.current().nextInt(10);
			int to = (from + 1 + ThreadLocalRandom.current().nextInt(9)) % 10;
			try {
				wallet.transfer("acc-" + from, "acc-" + to, Money.vnd(1));
			}
			catch (InsufficientFundsException ignored) {
				// hợp lệ: tài khoản cạn tiền thì từ chối, tổng vẫn phải giữ nguyên
			}
		});
		assertThat(wallet.total()).isEqualTo(before);
		for (int i = 0; i < 10; i++) {
			Account account = wallet.account("acc-" + i);
			assertThat(account.ledgerBalance()).isEqualTo(account.balance());
		}
	}

	@Test
	void oppositeDirectionsDoNotDeadlock() {
		TransferService wallet = new TransferService();
		wallet.open("A", Tier.STANDARD, Money.vnd(100_000_000));
		wallet.open("B", Tier.STANDARD, Money.vnd(100_000_000));
		Money before = wallet.total();
		assertTimeoutPreemptively(Duration.ofSeconds(20), () -> {
			ExecutorService pool = Executors.newFixedThreadPool(8);
			CountDownLatch start = new CountDownLatch(1);
			List<Future<?>> futures = new ArrayList<>();
			for (int t = 0; t < 8; t++) {
				boolean aToB = t % 2 == 0;
				futures.add(pool.submit(() -> {
					start.await();
					for (int i = 0; i < 5_000; i++) {
						wallet.transfer(aToB ? "A" : "B", aToB ? "B" : "A", Money.vnd(1));
					}
					return null;
				}));
			}
			start.countDown();
			for (Future<?> future : futures) {
				future.get();
			}
			pool.shutdown();
		});
		assertThat(wallet.total()).isEqualTo(before);
		assertThat(wallet.balance(TransferService.FEE_ACCOUNT)).isEqualTo(Money.vnd(40_000L * 1_100));
	}

	@Test
	void virtualThreadsRunTenThousandTransfers() throws Exception {
		TransferService wallet = new TransferService();
		wallet.open("A", Tier.VIP, Money.vnd(10_000));
		wallet.open("B", Tier.VIP, Money.vnd(0));
		try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
			List<Future<Long>> futures = new ArrayList<>();
			for (int i = 0; i < 10_000; i++) {
				futures.add(pool.submit(() -> wallet.transfer("A", "B", Money.vnd(1))));
			}
			for (Future<Long> future : futures) {
				future.get();
			}
		}
		assertThat(wallet.balance("A")).isEqualTo(Money.vnd(0));
		assertThat(wallet.balance("B")).isEqualTo(Money.vnd(10_000));
		assertThat(wallet.account("B").entries()).hasSize(10_000);
	}

	private static void runInParallel(int threads, int iterations, Runnable body) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(threads);
		CountDownLatch start = new CountDownLatch(1);
		List<Future<?>> futures = new ArrayList<>();
		for (int t = 0; t < threads; t++) {
			futures.add(pool.submit(() -> {
				start.await();
				for (int i = 0; i < iterations; i++) {
					body.run();
				}
				return null;
			}));
		}
		start.countDown();
		for (Future<?> future : futures) {
			future.get();
		}
		pool.shutdown();
	}
}
