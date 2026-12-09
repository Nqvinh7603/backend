package com.example.payout;

import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.stereotype.Service;

@Service
public class PayoutService {

    private static final Duration BANK_TIMEOUT = Duration.ofSeconds(30);

    private final PayoutLedger ledger;
    private final BankClient bankClient;

    public PayoutService(PayoutLedger ledger, BankClient bankClient) {
        this.ledger = ledger;
        this.bankClient = bankClient;
    }

    /** Pays the merchant's available balance to their bank account. */
    public synchronized PayoutResult payOut(long merchantId) {
        BigDecimal amount = ledger.availableBalance(merchantId);
        if (amount.signum() <= 0) {
            return PayoutResult.nothingToPay(merchantId);
        }
        String transferId = bankClient.transfer(merchantId, amount, BANK_TIMEOUT);
        ledger.recordPayout(merchantId, amount, transferId);
        return PayoutResult.paid(merchantId, amount, transferId);
    }
}
