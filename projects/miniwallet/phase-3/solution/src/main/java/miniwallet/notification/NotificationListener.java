package miniwallet.notification;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consumer group "notification". Kafka giao at-least-once nên cùng một event có thể tới hai lần: ghi event_id vào
 * processed_event (PRIMARY KEY) cùng transaction với thông báo; trùng thì bỏ qua. Offset commit sau khi hàm trả về.
 */
@Component
class NotificationListener {

	public static final String ID = "notification";

	private final JdbcTemplate jdbc;
	private final JsonMapper json;

	NotificationListener(JdbcTemplate jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	@KafkaListener(id = ID, groupId = "notification", topics = "${miniwallet.events.topic}")
	@Transactional
	void on(String payload) {
		JsonNode event = json.readTree(payload);
		String eventId = event.path("eventId").asString();
		int fresh = jdbc.update("insert into notification.processed_event (event_id) values (?) on conflict do nothing", eventId);
		if (fresh == 0) {
			return;
		}
		String message = "Nạp thành công %s VND".formatted(event.path("amount").asString());
		jdbc.update("insert into notification.notification (event_id, account_id, message) values (?, ?, ?)", eventId, event.path("accountId").asLong(), message);
	}
}
