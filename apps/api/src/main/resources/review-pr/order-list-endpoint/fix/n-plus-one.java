public interface OrderRepository extends JpaRepository<Order, Long> {

    // One statement: join the customer, count items in a subquery, only the columns the list shows.
    @Query(value = """
            select new com.example.shop.order.OrderSummaryResponse(
                o.id, c.fullName, size(o.items), o.total, o.status, o.createdAt)
            from Order o join o.customer c
            """,
            countQuery = "select count(o) from Order o")
    Page<OrderSummaryResponse> findSummaries(Pageable pageable);
}
