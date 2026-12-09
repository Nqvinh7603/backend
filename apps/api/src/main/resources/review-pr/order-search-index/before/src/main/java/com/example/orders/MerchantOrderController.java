package com.example.orders;

import com.example.security.MerchantUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/merchant/orders")
public class MerchantOrderController {

    private final CustomerOrderRepository orderRepository;

    public MerchantOrderController(CustomerOrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    @GetMapping("/{id}")
    public OrderDetail get(@AuthenticationPrincipal MerchantUser merchant, @PathVariable long id) {
        return orderRepository.findByIdAndMerchantId(id, merchant.merchantId())
                .map(OrderDetail::from)
                .orElseThrow(() -> new OrderNotFoundException(id));
    }
}
