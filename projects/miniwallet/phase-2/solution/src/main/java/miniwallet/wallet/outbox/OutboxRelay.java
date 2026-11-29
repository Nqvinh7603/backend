package miniwallet.wallet.outbox;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lấy một lô dòng chưa gửi, gửi, đánh dấu đã gửi, tất cả trong một transaction. FOR UPDATE SKIP LOCKED: relay thứ hai
 * bỏ qua các dòng relay thứ nhất đang giữ, nên hai relay song song không gửi trùng. Crash sau publish, trước commit thì
 * dòng được gửi lại: at-least-once, consumer phải chống trùng theo id.
 */
@Component
public class OutboxRelay {

	private final JdbcTemplate jdbc;
	private final EventPublisher publisher;

	public OutboxRelay(JdbcTemplate jdbc, EventPublisher publisher) {
		this.jdbc = jdbc;
		this.publisher = publisher;
	}

	/** Trả số event đã gửi trong lô này. */
	@Transactional
	public int relayBatch(int size) {
		List<OutboxEvent> batch = jdbc.query("""
				select id, aggregate_id, event_type, payload from outbox_event
				where published_at is null order by id limit ? for update skip locked""",
				(rs, row) -> new OutboxEvent(rs.getLong("id"), rs.getLong("aggregate_id"), rs.getString("event_type"), rs.getString("payload")), size);
		for (OutboxEvent event : batch) {
			publisher.publish(event);
			jdbc.update("update outbox_event set published_at = now() where id = ?", event.id());
		}
		return batch.size();
	}
}
