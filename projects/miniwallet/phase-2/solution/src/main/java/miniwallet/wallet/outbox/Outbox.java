package miniwallet.wallet.outbox;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Ghi event vào bảng outbox trong CÙNG transaction với thay đổi nghiệp vụ. */
@Component
public class Outbox {

	private final JdbcTemplate jdbc;

	public Outbox(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void add(long aggregateId, String type, String payload) {
		jdbc.update("insert into outbox_event (aggregate_id, event_type, payload) values (?, ?, ?)", aggregateId, type, payload);
	}
}
