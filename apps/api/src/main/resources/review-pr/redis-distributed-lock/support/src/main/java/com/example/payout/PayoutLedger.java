package com.example.payout;

import java.math.BigDecimal;
import java.util.List;

public interface PayoutLedger {

    BigDecimal availableBalance(long merchantId);

    void recordPayout(long merchantId, BigDecimal amount, String transferId);

    List<Long> merchantsWithAvailableBalance();
}
