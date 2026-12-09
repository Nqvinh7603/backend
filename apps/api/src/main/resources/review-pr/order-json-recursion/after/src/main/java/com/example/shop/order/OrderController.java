package com.example.shop.order;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public List<OrderSummary> listForCustomer(@RequestParam long customerId) {
        return orderService.listForCustomer(customerId);
    }

    @GetMapping("/{id}")
    public Order get(@PathVariable long id) { //#entity-recursion
        return orderService.getOrder(id);
    }
}
