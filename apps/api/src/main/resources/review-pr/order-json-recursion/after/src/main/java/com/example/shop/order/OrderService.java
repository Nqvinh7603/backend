package com.example.shop.order;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orderRepository;

    public OrderService(OrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    @Transactional(readOnly = true)
    public List<OrderSummary> listForCustomer(long customerId) {
        return orderRepository.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
                .map(order -> new OrderSummary(order.getId(), order.getStatus(), order.getTotal(), order.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public Order getOrder(long id) { //#+entity-recursion
        return orderRepository.findById(id)
                .orElseThrow(() -> new OrderNotFoundException(id)); //#ok-1
    }
}
