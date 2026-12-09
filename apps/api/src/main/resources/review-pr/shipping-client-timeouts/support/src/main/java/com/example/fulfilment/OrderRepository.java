package com.example.fulfilment;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface OrderRepository extends JpaRepository<Order, Long> {

    @Query("select new com.example.fulfilment.ShippingView(o.id, o.status, o.recipientName, o.phone, o.address, o.weightGrams)"
            + " from Order o where o.id = :id")
    Optional<ShippingView> findShippingView(long id);

    @Transactional
    @Modifying
    @Query("update Order o set o.status = com.example.fulfilment.OrderStatus.SHIPPED, o.trackingNumber = :tracking"
            + " where o.id = :id and o.status = com.example.fulfilment.OrderStatus.PACKED")
    int markShipped(long id, String tracking);
}
