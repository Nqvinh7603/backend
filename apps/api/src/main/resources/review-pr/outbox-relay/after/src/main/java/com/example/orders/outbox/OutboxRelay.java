package com.example.orders.outbox;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Publishes rows that OrderService wrote to outbox_event (same transaction as the order change)
 * to Kafka, so the DB and the topic never disagree.
 */
@Component
public class OutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(OutboxRelay.class);
    private static final Duration RETENTION = Duration.ofDays(7);

    private final OutboxRepository outboxRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final Clock clock;

    public OutboxRelay(OutboxRepository outboxRepository, KafkaTemplate<String, String> kafkaTemplate,
                       Clock clock) {
        this.outboxRepository = outboxRepository;
        this.kafkaTemplate = kafkaTemplate;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 500) //#every-pod-polls
    @Transactional
    public void publishPending() {
        List<OutboxEvent> pending = outboxRepository.findByStatusOrderByIdAsc(OutboxStatus.PENDING); //#+every-pod-polls,+unbounded-batch
        if (pending.isEmpty()) {
            return;
        }
        for (OutboxEvent event : pending) {
            ProducerRecord<String, String> record = //#no-record-key
                    new ProducerRecord<>(event.getTopic(), event.getPayload()); //#no-record-key
            record.headers().add("event-id", event.getEventId().toString().getBytes(StandardCharsets.UTF_8));
            record.headers().add("event-type", event.getType().getBytes(StandardCharsets.UTF_8));
            kafkaTemplate.send(record); //#marked-sent-before-ack
            event.markSent(clock.instant()); //#marked-sent-before-ack
        }
        log.info("Relayed {} outbox events", pending.size());
    }

    @Scheduled(cron = "0 30 3 * * *")
    @Transactional
    public void purgeSent() {
        int deleted = outboxRepository.deleteSentBefore(clock.instant().minus(RETENTION));
        log.info("Purged {} sent outbox events older than {}", deleted, RETENTION);
    }
}
