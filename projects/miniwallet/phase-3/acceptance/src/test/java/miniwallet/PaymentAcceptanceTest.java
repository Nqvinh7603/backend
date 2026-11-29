package miniwallet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.config.KafkaListenerEndpointRegistry;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.MessageListenerContainer;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Phase 3 "done": nạp tiền qua IPN muộn, trùng hay lỗi ví đều cộng tiền đúng một lần; thông báo đi qua Kafka,
 * tắt notification thì thông báo tới trễ chứ không mất, và event trùng chỉ sinh một thông báo.
 * Labs: microservices-ranh-gioi-service, message-broker-va-cach-chon, kafka-vi-sao-nhanh-va-ben.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(AcceptanceContainers.class)
class PaymentAcceptanceTest {

	static final FakeWallet WALLET = new FakeWallet();

	@DynamicPropertySource
	static void wallet(DynamicPropertyRegistry registry) {
		registry.add("miniwallet.wallet.base-url", WALLET::baseUrl);
	}

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	KafkaTemplate<String, String> kafka;

	@Autowired
	KafkaListenerEndpointRegistry listeners;

	Api api;

	@BeforeEach
	void setUp() {
		api = new Api(port);
		WALLET.down.set(false);
	}

	String createTopup(long accountId, String amount) {
		Api.Response created = api.post("/topups", Map.of("accountId", accountId, "amount", amount));
		assertThat(created.status()).as("POST /topups").isEqualTo(201);
		assertThat(created.text("status")).isEqualTo("PENDING");
		return created.text("txnRef");
	}

	Api.Response ipn(String txnRef, String amount, String status) {
		return api.post("/ipn", Map.of("txnRef", txnRef, "amount", amount, "status", status));
	}

	String status(String txnRef) {
		return api.get("/topups/" + txnRef).text("status");
	}

	long notifications(long accountId) {
		return jdbc.queryForObject("select count(*) from notification.notification where account_id = ?", Long.class, accountId);
	}

	@Test
	void duplicateIpnCreditsTheWalletOnceAndNotifiesOnce() {
		long account = 1001;
		String txnRef = createTopup(account, "50000.00");
		assertThat(ipn(txnRef, "50000.00", "SUCCESS").status()).isEqualTo(200);
		Api.Response again = ipn(txnRef, "50000.00", "SUCCESS");
		assertThat(again.status()).isEqualTo(200);
		assertThat(again.text("result")).isEqualTo("DUPLICATE");
		assertThat(status(txnRef)).isEqualTo("CREDITED");
		assertThat(WALLET.creditsByKey).containsEntry("topup-" + txnRef, account);
		await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> assertThat(notifications(account)).isEqualTo(1));
	}

	@Test
	void walletDownMeansRetryLaterAndStillOneCredit() {
		long account = 1002;
		String txnRef = createTopup(account, "20000.00");
		WALLET.down.set(true);
		Api.Response first = ipn(txnRef, "20000.00", "SUCCESS");
		assertThat(first.status()).as("tell the gateway to retry").isEqualTo(503);
		assertThat(status(txnRef)).isNotEqualTo("CREDITED");
		WALLET.down.set(false);
		assertThat(ipn(txnRef, "20000.00", "SUCCESS").status()).isEqualTo(200);
		assertThat(status(txnRef)).isEqualTo("CREDITED");
		assertThat(WALLET.creditsByKey.keySet().stream().filter(key -> key.equals("topup-" + txnRef))).hasSize(1);
	}

	@Test
	void wrongAmountOrUnknownTopupIsRejected() {
		String txnRef = createTopup(1003, "10000.00");
		Api.Response mismatch = ipn(txnRef, "99999.00", "SUCCESS");
		assertThat(mismatch.status()).isEqualTo(400);
		assertThat(mismatch.text("code")).isEqualTo("AMOUNT_MISMATCH");
		assertThat(ipn("no-such-ref", "1.00", "SUCCESS").status()).isEqualTo(404);
		assertThat(status(txnRef)).isEqualTo("PENDING");
	}

	@Test
	void failedPaymentNeverCredits() {
		String txnRef = createTopup(1004, "10000.00");
		assertThat(ipn(txnRef, "10000.00", "FAILED").status()).isEqualTo(200);
		assertThat(ipn(txnRef, "10000.00", "SUCCESS").text("result")).isEqualTo("DUPLICATE");
		assertThat(status(txnRef)).isEqualTo("FAILED");
		assertThat(WALLET.creditsByKey).doesNotContainKey("topup-" + txnRef);
	}

	@Test
	void notificationDownMeansLateNotLost() {
		long account = 1005;
		MessageListenerContainer container = listeners.getListenerContainer("notification");
		assertThat(container).as("a @KafkaListener with id \"notification\"").isNotNull();
		container.stop();
		try {
			String txnRef = createTopup(account, "30000.00");
			assertThat(ipn(txnRef, "30000.00", "SUCCESS").status()).as("payment works while notification is down").isEqualTo(200);
			await().during(Duration.ofSeconds(2)).atMost(Duration.ofSeconds(3)).until(() -> notifications(account) == 0);
		}
		finally {
			container.start();
		}
		await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> assertThat(notifications(account)).isEqualTo(1));
	}

	@Test
	void aRedeliveredEventGivesOneNotification() throws Exception {
		long account = 1006;
		String event = """
				{"eventId":"redelivered-1006","type":"TopupSucceeded","accountId":1006,"amount":"5000.00","txnRef":"x"}""";
		kafka.send("wallet.events", String.valueOf(account), event).get();
		kafka.send("wallet.events", String.valueOf(account), event).get();
		await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> assertThat(notifications(account)).isEqualTo(1));
		Thread.sleep(1_000);
		assertThat(notifications(account)).isEqualTo(1);
	}

	@Test
	void producerIsDurable() {
		Map<String, Object> config = kafka.getProducerFactory().getConfigurationProperties();
		assertThat(String.valueOf(config.get("acks"))).isIn("all", "-1");
		assertThat(String.valueOf(config.get("enable.idempotence"))).isEqualTo("true");
	}
}
