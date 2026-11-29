package miniwallet.payment;

import java.math.BigDecimal;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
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

	/** Chờ broker xác nhận (acks=all) rồi mới trả; lỗi thì IPN trả 503 để cổng gửi lại. eventId cố định theo txnRef. */
	public void topupSucceeded(long accountId, BigDecimal amount, String txnRef) {
		TopupSucceeded event = new TopupSucceeded("topup-" + txnRef, "TopupSucceeded", accountId, amount.toPlainString(), txnRef);
		try {
			kafka.send(topic, String.valueOf(accountId), json.writeValueAsString(event)).get(10, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new PaymentException(HttpStatus.SERVICE_UNAVAILABLE, "EVENT_NOT_SENT", "interrupted");
		}
		catch (ExecutionException | TimeoutException e) {
			throw new PaymentException(HttpStatus.SERVICE_UNAVAILABLE, "EVENT_NOT_SENT", "Kafka did not acknowledge: " + e.getMessage());
		}
	}
}
