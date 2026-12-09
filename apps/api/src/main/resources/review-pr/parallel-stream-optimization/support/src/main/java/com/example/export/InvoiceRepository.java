package com.example.export;

import java.util.Date;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    @Query("select i from Invoice i where i.issuedAt >= :from and i.issuedAt < :to order by i.number")
    List<Invoice> findIssuedBetween(@Param("from") Date from, @Param("to") Date to);
}
