package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import miniwallet.wallet.outbox.EventPublisher;
import miniwallet.wallet.outbox.OutboxEvent;
import miniwallet.wallet.outbox.OutboxRelay;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Lab: distributed-transaction-saga-2pc-outbox. */
class OutboxAcceptanceTest extends AcceptanceTestBase {

	@Autowired
	WalletService wallet;

	@Autowired
	OutboxRelay relay;

	@Autowired
	EventPublisher publisher;

	@Test
	void everyTransferWritesExactlyOneOutboxRowAndTwoRelaysNeverSendTwice() throws Exception {
		RecordingPublisher recording = (RecordingPublisher) publisher;
		drain();
		recording.events.clear();

		long a = open("alice", "1000.00");
		long b = open("bob", "0");
		for (int i = 0; i < 100; i++) {
			wallet.transfer(a, b, new BigDecimal("1.00"));
		}
		Long transfers = jdbc.queryForObject("select count(*) from transfer where from_account_id = ?", Long.class, a);
		Long rows = jdbc.queryForObject("select count(*) from outbox_event where event_type = 'TransferCompleted' and aggregate_id in (select id from transfer where from_account_id = ?)", Long.class, a);
		assertThat(transfers).isEqualTo(100);
		assertThat(rows).isEqualTo(100);

		List<Callable<Integer>> relays = new ArrayList<>();
		for (int r = 0; r < 2; r++) {
			relays.add(() -> {
				int sent = 0;
				int batch;
				while ((batch = relay.relayBatch(10)) > 0) {
					sent += batch;
				}
				return sent;
			});
		}
		List<Integer> sent = runTogether(relays);
		List<Long> ids = recording.events.stream().map(OutboxEvent::id).toList();
		assertThat(sent.get(0) + sent.get(1)).isEqualTo(ids.size());
		assertThat(ids).doesNotHaveDuplicates().hasSize(100);
		assertThat(jdbc.queryForObject("select count(*) from outbox_event where published_at is null", Long.class)).isZero();
		assertThat(recording.events).allSatisfy(event -> assertThat(event.type()).isEqualTo("TransferCompleted"));
	}

	@Test
	void aFailedTransferLeavesNoEvent() {
		long a = open("alice", "10.00");
		long b = open("bob", "0");
		Long before = jdbc.queryForObject("select count(*) from outbox_event", Long.class);
		assertThat(transfer(a, b, "50.00").status()).isEqualTo(422);
		assertThat(jdbc.queryForObject("select count(*) from outbox_event", Long.class)).isEqualTo(before);
	}

	private void drain() {
		while (relay.relayBatch(100) > 0) {
			// gửi hết event của các test khác trước khi đếm
		}
	}
}
