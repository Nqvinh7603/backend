package com.example.orders;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoyaltyService {

    private final PointsLedgerRepository ledger;

    public LoyaltyService(PointsLedgerRepository ledger) {
        this.ledger = ledger;
    }

    @Transactional(readOnly = true)
    public long balance(long customerId) {
        return ledger.sumPoints(customerId);
    }
}
