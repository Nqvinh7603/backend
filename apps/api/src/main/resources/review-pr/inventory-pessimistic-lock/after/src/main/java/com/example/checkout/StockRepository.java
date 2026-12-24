package com.example.checkout;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StockRepository extends JpaRepository<Stock, Long> {

    Optional<Stock> findBySku(String sku);

    /** SELECT ... FOR UPDATE: other checkouts wait until this transaction ends. */
    @Lock(LockModeType.PESSIMISTIC_WRITE) //#ok-2
    @Query("select s from Stock s where s.sku = :sku") //#ok-2
    Optional<Stock> findBySkuForUpdate(@Param("sku") String sku);
}
