@GetMapping
public PagedModel<OrderSummaryResponse> list(
        @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
    return new PagedModel<>(orderService.listOrders(pageable));
}

// application.yml
// spring.data.web.pageable.max-page-size: 100
