package miniwallet.wallet.outbox;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "miniwallet.outbox.scheduler.enabled", havingValue = "true", matchIfMissing = true)
class OutboxScheduler {

	private final OutboxRelay relay;

	OutboxScheduler(OutboxRelay relay) {
		this.relay = relay;
	}

	@Scheduled(fixedDelayString = "${miniwallet.outbox.relay-interval:1s}")
	void relay() {
		while (relay.relayBatch(100) == 100) {
			// còn nữa thì gửi tiếp
		}
	}
}
