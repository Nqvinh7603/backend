package com.example.orders;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final ApplicationEventPublisher events;

    public OrderService(OrderRepository orderRepository, ApplicationEventPublisher events) {
        this.orderRepository = orderRepository;
        this.events = events;
    }

    @Transactional
    public Order placeOrder(PlaceOrderRequest request) {
        Order order = orderRepository.save(Order.create(request));
        // Side effects live in listeners, so placing an order stays a pure database operation.
        events.publishEvent(new OrderPlacedEvent(
                order.getId(), order.getCustomerId(), order.getCustomerEmail(), order.getTotal()));
        return order;
    }
}
