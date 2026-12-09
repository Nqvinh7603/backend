public record OrderItemResponse(Long id, String productName, int quantity, BigDecimal unitPrice) {
}

public record OrderDetailResponse(Long id, OrderStatus status, BigDecimal total, Instant createdAt,
                                  List<OrderItemResponse> items) {
}

// Controller: the API contract is a DTO, never the entity.
@GetMapping("/{id}")
public OrderDetailResponse get(@PathVariable long id) {
    return orderService.getOrder(id);
}

// OrderService: map inside the transaction; items have no link back to the order.
@Transactional(readOnly = true)
public OrderDetailResponse getOrder(long id) {
    Order order = orderRepository.findWithItemsById(id).orElseThrow(() -> new OrderNotFoundException(id));
    List<OrderItemResponse> items = order.getItems().stream()
            .map(i -> new OrderItemResponse(i.getId(), i.getProductName(), i.getQuantity(), i.getUnitPrice()))
            .toList();
    return new OrderDetailResponse(order.getId(), order.getStatus(), order.getTotal(), order.getCreatedAt(), items);
}
