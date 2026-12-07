package com.example.shop.order;

import java.math.BigDecimal;

public record OrderDetailResponse(long id, BigDecimal total, OrderStatus status) {

    static OrderDetailResponse from(Order order) {
        return new OrderDetailResponse(order.getId(), order.getTotal(), order.getStatus());
    }
}
