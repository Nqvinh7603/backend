@GetMapping
public PageResponse<OrderSummary> search(@AuthenticationPrincipal MerchantUser merchant,
                                         @RequestParam OrderStatus status,
                                         @RequestParam(defaultValue = "") String q,
                                         @RequestParam(defaultValue = "0") @Min(0) int page,
                                         @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
    ...
}
