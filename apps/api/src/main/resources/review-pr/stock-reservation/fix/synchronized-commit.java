@Transactional
public void reserve(List<OrderLine> lines) {
    // No synchronized: the database row lock taken by the conditional update
    // is held until commit and is shared by every instance of the service.
    List<OrderLine> ordered = lines.stream()
            .sorted(Comparator.comparingLong(OrderLine::productId))  // same lock order everywhere: no deadlock
            .toList();
    for (OrderLine line : ordered) {
        if (productRepository.decrementIfAvailable(line.productId(), line.quantity()) == 0) {
            throw new OutOfStockException(line.productId(), line.quantity());
        }
    }
}
