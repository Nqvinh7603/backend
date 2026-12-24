package com.example.orders;

import com.example.security.MerchantUser;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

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

    @GetMapping
    public PageResponse<OrderSummary> search(@AuthenticationPrincipal MerchantUser merchant, //#ok-1
                                             @RequestParam OrderStatus status, //#ok-2
                                             @RequestParam(defaultValue = "") String q,
                                             @RequestParam(defaultValue = "0") @Min(0) int page,
                                             @RequestParam(defaultValue = "20") int size) { //#unbounded-page-size
        String term = q.strip();
        if (!term.isEmpty() && term.length() < 3) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search term must be at least 3 characters");
        }
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")); //#unbounded-page-size
        Page<OrderSummary> result = orderRepository.search(merchant.merchantId(), status, term, pageable);
        return PageResponse.from(result);
    }
}
