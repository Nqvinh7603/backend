package miniwallet.wallet.outbox;

/** Một dòng outbox: id tăng dần, aggregateId là id transfer, payload là JSON. */
public record OutboxEvent(long id, long aggregateId, String type, String payload) {
}
