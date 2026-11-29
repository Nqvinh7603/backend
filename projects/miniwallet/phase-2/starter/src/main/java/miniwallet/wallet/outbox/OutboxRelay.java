package miniwallet.wallet.outbox;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * TODO(lab distributed-transaction-saga-2pc-outbox):
 * 1. Migration V3/V4: bảng outbox_event(id, aggregate_id, event_type, payload, created_at, published_at) và các bảng bạn cần.
 * 2. Trong WalletService.transfer, INSERT một dòng "TransferCompleted" CÙNG transaction.
 * 3. relayBatch: lấy tối đa size dòng chưa gửi, publish, đặt published_at; hai relay song song không gửi trùng.
 */
@Component
public class OutboxRelay {

	private final JdbcTemplate jdbc;
	private final EventPublisher publisher;

	public OutboxRelay(JdbcTemplate jdbc, EventPublisher publisher) {
		this.jdbc = jdbc;
		this.publisher = publisher;
	}

	/** Trả số event đã gửi trong lô này (0 khi hết). */
	public int relayBatch(int size) {
		throw new UnsupportedOperationException("TODO: relayBatch");
	}
}
