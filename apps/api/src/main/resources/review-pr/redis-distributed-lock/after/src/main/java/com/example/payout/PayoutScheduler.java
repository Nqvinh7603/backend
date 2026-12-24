package com.example.payout;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class PayoutScheduler {

    private static final Logger log = LoggerFactory.getLogger(PayoutScheduler.class);

    private final PayoutLedger ledger;
    private final PayoutService payoutService;

    public PayoutScheduler(PayoutLedger ledger, PayoutService payoutService) {
        this.ledger = ledger;
        this.payoutService = payoutService;
    }

    /** Runs on every replica; the Redis lock in payOut makes sure each merchant is paid by one of them. */
    @Scheduled(cron = "0 */5 * * * *")
    public void payOutAll() {
        for (long merchantId : ledger.merchantsWithAvailableBalance()) {
            try {
                PayoutResult result = payoutService.payOut(merchantId);
                log.info("Payout run for merchant {}: {}", merchantId, result.status());
            } catch (RuntimeException e) { //#ok-3
                log.error("Payout failed for merchant {}", merchantId, e); //#ok-3
            } //#ok-3
        }
    }
}
