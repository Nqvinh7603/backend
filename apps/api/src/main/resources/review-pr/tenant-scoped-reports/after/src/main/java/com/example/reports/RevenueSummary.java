package com.example.reports;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;

/** Serializable so it can be stored in the Redis cache. */
public record RevenueSummary(
        YearMonth month,
        BigDecimal revenue,
        long invoiceCount,
        List<TopCustomer> topCustomers) implements Serializable {

    public record TopCustomer(long customerId, BigDecimal total) implements Serializable {
    }
}
