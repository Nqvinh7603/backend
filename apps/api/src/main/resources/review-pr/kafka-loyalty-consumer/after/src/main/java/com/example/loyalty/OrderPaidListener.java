package com.example.loyalty;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class OrderPaidListener {

    private static final Logger log = LoggerFactory.getLogger(OrderPaidListener.class);

    private final LoyaltyService loyaltyService;
    private final ObjectMapper objectMapper;
    private final ExecutorService executor = Executors.newFixedThreadPool(8); //#commit-before-processing

    public OrderPaidListener(LoyaltyService loyaltyService, ObjectMapper objectMapper) {
        this.loyaltyService = loyaltyService;
        this.objectMapper = objectMapper;
    }

    @KafkaListener(topics = "order.paid", groupId = "loyalty-service")
    public void onOrderPaid(String payload) {
        // Hand off so the consumer thread can poll the next records right away.
        executor.submit(() -> handle(payload)); //#commit-before-processing
    }

    void handle(String payload) {
        try {
            OrderPaidEvent event = objectMapper.readValue(payload, OrderPaidEvent.class); //#ok-1
            loyaltyService.addPoints(event.customerId(), event.amount());
            log.info("Awarded points for order {}", event.orderId());
        } catch (Exception e) { //#swallowed-exception
            log.warn("Skipping order.paid message: {}", e.getMessage()); //#swallowed-exception
        }
    }
}
