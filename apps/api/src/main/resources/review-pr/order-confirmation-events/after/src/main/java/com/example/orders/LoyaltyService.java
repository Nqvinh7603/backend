package com.example.orders;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoyaltyService {

    private static final BigDecimal VND_PER_POINT = new BigDecimal("10000");

    private final PointsLedgerRepository ledger;

    public LoyaltyService(PointsLedgerRepository ledger) {
        this.ledger = ledger;
    }

    @Transactional(readOnly = true)
    public long balance(long customerId) {
        return ledger.sumPoints(customerId);
    }

    /** 1 point per 10,000 VND; the unique order_id on the ledger stops double awards. */
    @Transactional //#after-commit-write-lost
    public void awardForOrder(long customerId, long orderId, BigDecimal orderTotal) {
        long points = orderTotal.divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact(); //#ok-3
        ledger.save(new PointsEntry(customerId, orderId, points));
    }
}
