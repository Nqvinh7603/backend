package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;

/**
 * Requirement của POST /topups viết thành Given/When/Then (lab phong-van-system-design-quy-trinh-va-yeu-cau).
 * Giờ cố định: 2026-11-28 09:00 giờ Việt Nam.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TopupRequirementsAcceptanceTest.FixedClock.class)
class TopupRequirementsAcceptanceTest {

	static final Instant NOW = Instant.parse("2026-11-28T02:00:00Z");
	static final AtomicLong ACCOUNTS = new AtomicLong(10_000);

	@TestConfiguration(proxyBeanMethods = false)
	static class FixedClock {

		@Bean
		@Primary
		Clock fixedClock() {
			return Clock.fixed(NOW, ZoneId.of("Asia/Ho_Chi_Minh"));
		}
	}

	@LocalServerPort
	int port;

	Api api;
	long account;

	@BeforeEach
	void setUp() {
		api = new Api(port);
		account = ACCOUNTS.incrementAndGet();
	}

	Api.Response topup(String amount, String clientRequestId) {
		return api.post("/topups", Map.of("accountId", account, "amount", amount, "clientRequestId", clientRequestId));
	}

	@Test
	void givenAValidAmount_whenToppingUp_thenAPendingTopupExpiresIn15Minutes() {
		Api.Response created = topup("200000", UUID.randomUUID().toString());
		assertThat(created.status()).isEqualTo(201);
		assertThat(created.text("status")).isEqualTo("PENDING");
		assertThat(Instant.parse(created.text("expiresAt"))).isEqualTo(NOW.plusSeconds(15 * 60));
	}

	@Test
	void givenAnAmountOutsideTheRange_whenToppingUp_thenItIsRejected() {
		for (String amount : new String[] { "9999", "50000001", "0", "-1" }) {
			Api.Response rejected = topup(amount, UUID.randomUUID().toString());
			assertThat(rejected.status()).as(amount).isEqualTo(400);
			assertThat(rejected.text("code")).as(amount).isEqualTo("AMOUNT_OUT_OF_RANGE");
		}
		assertThat(topup("10000", UUID.randomUUID().toString()).status()).as("lower bound is allowed").isEqualTo(201);
		assertThat(topup("50000000", UUID.randomUUID().toString()).status()).as("upper bound is allowed").isEqualTo(201);
	}

	@Test
	void givenTheSameClientRequestId_whenRetrying_thenTheSameTopupComesBack() {
		String requestId = UUID.randomUUID().toString();
		Api.Response first = topup("300000", requestId);
		Api.Response retry = topup("300000", requestId);
		assertThat(first.status()).isEqualTo(201);
		assertThat(retry.status()).isEqualTo(200);
		assertThat(retry.body().path("topupId").asLong()).isEqualTo(first.body().path("topupId").asLong());
	}

	@Test
	void givenTodaysTotalReachesTheLimit_whenToppingUpAgain_thenItIsRejectedFor422() {
		assertThat(topup("50000000", UUID.randomUUID().toString()).status()).isEqualTo(201);
		assertThat(topup("50000000", UUID.randomUUID().toString()).status()).isEqualTo(201);
		Api.Response over = topup("10000", UUID.randomUUID().toString());
		assertThat(over.status()).isEqualTo(422);
		assertThat(over.text("code")).isEqualTo("DAILY_LIMIT_EXCEEDED");
	}
}
