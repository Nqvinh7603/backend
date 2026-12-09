package com.example.billing.receipt;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class PaymentSucceededListener {

    private static final Logger log = LoggerFactory.getLogger(PaymentSucceededListener.class);
    private static final String DEAD_LETTER_TOPIC = "payment.succeeded.DLT";
    private static final int MAX_ATTEMPTS = 6;
    private static final Duration FIRST_BACKOFF = Duration.ofSeconds(1);

    private final ObjectMapper objectMapper;
    private final ReceiptMailer receiptMailer;
    private final InvoiceService invoiceService;
    private final KafkaTemplate<String, String> kafkaTemplate;

    public PaymentSucceededListener(ObjectMapper objectMapper, ReceiptMailer receiptMailer,
                                    InvoiceService invoiceService, KafkaTemplate<String, String> kafkaTemplate) {
        this.objectMapper = objectMapper;
        this.receiptMailer = receiptMailer;
        this.invoiceService = invoiceService;
        this.kafkaTemplate = kafkaTemplate;
    }

    @KafkaListener(topics = "payment.succeeded", groupId = "billing-receipts")
    public void onPaymentSucceeded(ConsumerRecord<String, String> record) throws InterruptedException {
        PaymentSucceeded event;
        try {
            event = objectMapper.readValue(record.value(), PaymentSucceeded.class);
        } catch (JsonProcessingException e) {
            log.error("Unreadable payment.succeeded at offset {}", record.offset(), e);
            deadLetter(record);
            return;
        }
        for (int attempt = 1; ; attempt++) {
            try {
                handle(event);
                return;
            } catch (EInvoiceUnavailableException e) {
                if (attempt == MAX_ATTEMPTS) {
                    log.error("Giving up on payment {} after {} attempts", event.paymentId(), attempt, e);
                    deadLetter(record);
                    return;
                }
                long backoffMs = FIRST_BACKOFF.toMillis() << (attempt - 1); // 1, 2, 4, 8, 16 s
                log.warn("e-invoice API unavailable for payment {}, retry {} in {} ms",
                        event.paymentId(), attempt, backoffMs);
                Thread.sleep(backoffMs); //#blocking-retry-in-listener
            }
        }
    }

    private void handle(PaymentSucceeded event) {
        receiptMailer.sendReceipt(event.customerEmail(), event.paymentId(), event.amount()); //#email-inside-retry
        invoiceService.issueInvoice(event.paymentId(), event.customerId(), event.amount());
    }

    private void deadLetter(ConsumerRecord<String, String> record) {
        kafkaTemplate.send(DEAD_LETTER_TOPIC, record.value()); //#dlt-drops-key-and-headers
    }
}
