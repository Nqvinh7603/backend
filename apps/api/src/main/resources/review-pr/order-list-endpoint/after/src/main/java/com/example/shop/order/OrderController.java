package com.example.shop.order;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public List<OrderSummaryResponse> list() { //#no-pagination
        return orderService.listOrders(); //#no-pagination
    }

    @GetMapping("/{id}") //#ok-1
    public OrderDetailResponse get(@PathVariable long id) { //#ok-1
        return orderService.getOrder(id); //#ok-1
    }
}
