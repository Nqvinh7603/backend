package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;

/** Phase 5 "done" phần vận hành: probe cho orchestrator, metric cho Prometheus, không lộ endpoint nhạy cảm. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMetrics
class OperabilityAcceptanceTest {

	@LocalServerPort
	int port;

	Api api;

	@BeforeEach
	void setUp() {
		api = new Api(port);
	}

	@Test
	void livenessAndReadinessProbesAreUp() {
		assertThat(api.get("/actuator/health/liveness").text("status")).isEqualTo("UP");
		assertThat(api.get("/actuator/health/readiness").text("status")).isEqualTo("UP");
	}

	@Test
	void topupsAreCountedInPrometheus() {
		api.post("/topups", Map.of("accountId", 1, "amount", "20000", "clientRequestId", UUID.randomUUID().toString()));
		Api.Response metrics = api.get("/actuator/prometheus");
		assertThat(metrics.status()).isEqualTo(200);
		assertThat(metrics.text("raw")).contains("miniwallet_topups_accepted_total");
	}

	@Test
	void sensitiveEndpointsAreNotExposed() {
		assertThat(api.get("/actuator/env").status()).isEqualTo(404);
		assertThat(api.get("/actuator/heapdump").status()).isEqualTo(404);
		assertThat(api.get("/actuator/health").body().has("components")).as("no details to the outside").isFalse();
	}
}
