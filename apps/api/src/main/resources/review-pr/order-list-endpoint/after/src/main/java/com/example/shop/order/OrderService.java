package com.example.shop.order;

import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orderRepository;

    public OrderService(OrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    @Transactional(readOnly = true)
    public List<OrderSummaryResponse> listOrders() {
        List<Order> orders = orderRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")); //#no-pagination
        return orders.stream()
                .map(order -> new OrderSummaryResponse(
                        order.getId(),
                        order.getCustomer().getFullName(), //#n-plus-one
                        order.getItems().size(), //#n-plus-one
                        order.getTotal(),
                        order.getStatus(),
                        order.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public OrderDetailResponse getOrder(long id) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new OrderNotFoundException(id));
        return OrderDetailResponse.from(order);
    }
}
