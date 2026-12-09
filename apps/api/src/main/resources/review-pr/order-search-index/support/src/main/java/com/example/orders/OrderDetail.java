package com.example.orders;

import java.math.BigDecimal;

public record OrderDetail(long id, String code, OrderStatus status, BigDecimal total) {

    public static OrderDetail from(CustomerOrder order) {
        return new OrderDetail(order.getId(), order.getCode(), order.getStatus(), order.getTotal());
    }
}
