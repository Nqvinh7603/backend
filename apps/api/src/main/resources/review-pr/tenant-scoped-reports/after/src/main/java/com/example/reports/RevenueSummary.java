package com.example.reports;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;

/** Serializable so it can be stored in the Redis cache. */
public record RevenueSummary( //#ok-4
        YearMonth month, //#ok-4
        BigDecimal revenue, //#ok-4
        long invoiceCount, //#ok-4
        List<TopCustomer> topCustomers) implements Serializable { //#ok-4
//#ok-4
    public record TopCustomer(long customerId, BigDecimal total) implements Serializable { //#ok-4
    }
}
