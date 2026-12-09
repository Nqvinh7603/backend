package com.example.payout;

import java.math.BigDecimal;
import java.time.Duration;

public interface BankClient {

    /** Sends the money to the merchant's bank account and returns the bank's transfer id. */
    String transfer(long merchantId, BigDecimal amount, Duration timeout);
}
