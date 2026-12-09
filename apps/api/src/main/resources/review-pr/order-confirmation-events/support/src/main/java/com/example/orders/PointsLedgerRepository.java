package com.example.orders;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PointsLedgerRepository extends JpaRepository<PointsEntry, Long> {

    @Query("select coalesce(sum(e.points), 0) from PointsEntry e where e.customerId = :customerId")
    long sumPoints(@Param("customerId") long customerId);
}
