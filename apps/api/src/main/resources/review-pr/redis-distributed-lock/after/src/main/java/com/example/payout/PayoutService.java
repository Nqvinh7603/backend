package com.example.payout;

import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.stereotype.Service;

@Service
public class PayoutService {

    private static final Duration BANK_TIMEOUT = Duration.ofSeconds(30);
    private static final Duration LOCK_LEASE = Duration.ofSeconds(10); //#lease-shorter-than-work

    private final PayoutLedger ledger;
    private final BankClient bankClient;
    private final RedisLock redisLock;

    public PayoutService(PayoutLedger ledger, BankClient bankClient, RedisLock redisLock) {
        this.ledger = ledger;
        this.bankClient = bankClient;
        this.redisLock = redisLock;
    }

    /** Pays the merchant's available balance; only one replica pays a given merchant at a time. */
    public PayoutResult payOut(long merchantId) { //#ok-2
        return redisLock.withLock("payout:" + merchantId, LOCK_LEASE, () -> doPayOut(merchantId))
                .orElseGet(() -> PayoutResult.skipped(merchantId));
    }

    private PayoutResult doPayOut(long merchantId) {
        BigDecimal amount = ledger.availableBalance(merchantId);
        if (amount.signum() <= 0) {
            return PayoutResult.nothingToPay(merchantId);
        }
        String transferId = bankClient.transfer(merchantId, amount, BANK_TIMEOUT);
        ledger.recordPayout(merchantId, amount, transferId);
        return PayoutResult.paid(merchantId, amount, transferId);
    }
}
