public interface ProductRepository extends JpaRepository<Product, Long> {

    // Check and decrement in one statement: the row lock makes concurrent calls take turns,
    // and "stock >= :qty" is evaluated on the latest committed value.
    @Modifying
    @Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")
    int decrementIfAvailable(@Param("id") long id, @Param("qty") int qty);
}

// InventoryService.reserve
for (OrderLine line : lines) {
    if (productRepository.decrementIfAvailable(line.productId(), line.quantity()) == 0) {
        throw new OutOfStockException(line.productId(), line.quantity());
    }
}
