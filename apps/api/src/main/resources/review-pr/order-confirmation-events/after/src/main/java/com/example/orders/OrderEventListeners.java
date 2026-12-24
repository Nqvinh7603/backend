package com.example.orders;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class OrderEventListeners {

    private static final Logger log = LoggerFactory.getLogger(OrderEventListeners.class);

    private final OrderMailer mailer;
    private final LoyaltyService loyaltyService;
    private final AnalyticsClient analytics;

    public OrderEventListeners(OrderMailer mailer, LoyaltyService loyaltyService, AnalyticsClient analytics) {
        this.mailer = mailer;
        this.loyaltyService = loyaltyService;
        this.analytics = analytics;
    }

    /** The customer gets the confirmation as soon as the order is placed. */
    @EventListener //#email-before-commit
    public void sendConfirmation(OrderPlacedEvent event) {
        mailer.sendOrderConfirmation(event.customerEmail(), event.orderId(), event.total()); //#email-before-commit
        log.info("Confirmation email sent for order {}", event.orderId());
    }

    /** Points only for orders that were really committed. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void awardLoyaltyPoints(OrderPlacedEvent event) {
        loyaltyService.awardForOrder(event.customerId(), event.orderId(), event.total()); //#after-commit-write-lost
    }

    /** Analytics is best effort and can be slow, so it runs off the request thread. */
    @Async("eventExecutor") //#ok-1
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT) //#ok-1
    public void trackOrderPlaced(OrderPlacedEvent event) { //#ok-2
        analytics.track("order_placed", Map.of("orderId", event.orderId(), "total", event.total())); //#ok-2
    }
}
