package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.Test;

/** Lab: idempotency-trong-he-thong-phan-tan. */
class IdempotencyAcceptanceTest extends AcceptanceTestBase {

	@Test
	void retryWithTheSameKeyReturnsTheSameResponseAndMovesMoneyOnce() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		String key = UUID.randomUUID().toString();
		Api.Response first = transfer(a, b, "300.00", "Idempotency-Key", key);
		Api.Response retry = transfer(a, b, "300.00", "Idempotency-Key", key);
		assertThat(first.status()).isEqualTo(201);
		assertThat(retry.status()).isEqualTo(201);
		assertThat(retry.body()).isEqualTo(first.body());
		assertThat(dbBalance(a)).isEqualByComparingTo("700.00");
		assertThat(dbBalance(b)).isEqualByComparingTo("300.00");
	}

	@Test
	void twentyConcurrentRequestsWithOneKeyMoveMoneyOnce() throws Exception {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		String key = UUID.randomUUID().toString();
		List<Callable<Api.Response>> calls = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			calls.add(() -> transfer(a, b, "300.00", "Idempotency-Key", key));
		}
		Set<String> distinct = new HashSet<>();
		for (Api.Response response : runTogether(calls)) {
			distinct.add(response.status() + " " + response.body());
		}
		assertThat(distinct).hasSize(1);
		assertThat(distinct.iterator().next()).startsWith("201");
		assertThat(jdbc.queryForObject("select count(*) from transfer where from_account_id = ?", Long.class, a)).isEqualTo(1);
		assertThat(dbBalance(a)).isEqualByComparingTo("700.00");
	}

	@Test
	void sameKeyWithAnotherBodyIsRejected() {
		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		String key = UUID.randomUUID().toString();
		assertThat(transfer(a, b, "300.00", "Idempotency-Key", key).status()).isEqualTo(201);
		Api.Response reused = transfer(a, b, "500.00", "Idempotency-Key", key);
		assertThat(reused.status()).isEqualTo(422);
		assertThat(reused.text("code")).isEqualTo("IDEMPOTENCY_KEY_REUSED");
		assertThat(transfer(a, b, "100.00", "Idempotency-Key", UUID.randomUUID().toString()).status()).isEqualTo(201);
		assertThat(dbBalance(a)).isEqualByComparingTo("600.00");
	}
}
