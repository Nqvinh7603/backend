package com.example.orders;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, Long> {

    Optional<CustomerOrder> findByIdAndMerchantId(long id, long merchantId);

    @Query("""
            select new com.example.orders.OrderSummary(o.id, o.code, o.customerEmail, o.status, o.total, o.createdAt) //#ok-3
            from CustomerOrder o
            where o.merchantId = :merchantId
              and o.status = :status
              and lower(o.customerEmail) like lower(concat('%', :q, '%')) //#leading-wildcard
            """)
    Page<OrderSummary> search(long merchantId, OrderStatus status, String q, Pageable pageable); //#offset-and-count
}
