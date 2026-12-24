package com.example.fulfilment;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FulfilmentService {

    private static final Logger log = LoggerFactory.getLogger(FulfilmentService.class);

    private final OrderRepository orderRepository;
    private final CarrierClient carrierClient;

    public FulfilmentService(OrderRepository orderRepository, CarrierClient carrierClient) {
        this.orderRepository = orderRepository;
        this.carrierClient = carrierClient;
    }

    @Transactional
    public void markPacked(long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new OrderNotFoundException(orderId));
        order.markPacked();
    }

    // No transaction here: the carrier call can take seconds and must not hold a DB connection. //#ok-4
    public String ship(long orderId) { //#ok-4
        ShippingView order = orderRepository.findShippingView(orderId)
                .orElseThrow(() -> new OrderNotFoundException(orderId));
        if (order.status() != OrderStatus.PACKED) { //#+retry-duplicates
            throw new IllegalStateException("Order " + orderId + " is " + order.status() + ", expected PACKED"); //#+retry-duplicates
        } //#+retry-duplicates
        ShipmentResponse shipment = carrierClient.createShipment(ShipmentRequest.from(order));
        orderRepository.markShipped(orderId, shipment.trackingNumber()); //#null-on-failure
        log.info("Order {} shipped, tracking {}", orderId, shipment.trackingNumber());
        return shipment.trackingNumber();
    }
}
