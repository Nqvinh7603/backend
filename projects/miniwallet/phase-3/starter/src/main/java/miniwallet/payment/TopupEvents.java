package miniwallet.payment;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Gửi TopupSucceeded lên Kafka, key là accountId để các event của một tài khoản giữ thứ tự trong một partition. */
@Component
public class TopupEvents {

	public record TopupSucceeded(String eventId, String type, long accountId, String amount, String txnRef) {
	}

	private final KafkaTemplate<String, String> kafka;
	private final JsonMapper json;
	private final String topic;

	public TopupEvents(KafkaTemplate<String, String> kafka, JsonMapper json, @Value("${miniwallet.events.topic}") String topic) {
		this.kafka = kafka;
		this.json = json;
		this.topic = topic;
	}

	/** TODO(lab kafka-vi-sao-nhanh-va-ben): gửi event JSON lên topic, key = accountId, chờ broker xác nhận; eventId cố định theo txnRef. */
	public void topupSucceeded(long accountId, BigDecimal amount, String txnRef) {
		throw new UnsupportedOperationException("TODO: topupSucceeded");
	}
}
