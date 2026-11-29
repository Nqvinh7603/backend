package miniwallet.notification;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * TODO(lab message-broker-va-cach-chon): consumer group "notification" đọc topic ${miniwallet.events.topic}
 * (listener id "notification"); mỗi event TopupSucceeded ghi đúng một dòng notification.notification, kể cả khi Kafka giao lại event.
 */
@Component
class NotificationListener {

	private final JdbcTemplate jdbc;
	private final JsonMapper json;

	NotificationListener(JdbcTemplate jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}
}
