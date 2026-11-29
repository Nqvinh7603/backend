package miniwallet.wallet.outbox;

/** Nơi relay gửi event tới. Phase 2 chỉ ghi log; Phase 3 thay bằng Kafka. */
public interface EventPublisher {

	void publish(OutboxEvent event);
}
