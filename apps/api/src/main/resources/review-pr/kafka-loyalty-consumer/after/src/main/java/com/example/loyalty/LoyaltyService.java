package com.example.loyalty;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoyaltyService {

    private static final BigDecimal VND_PER_POINT = new BigDecimal("10000");

    private final LoyaltyAccountRepository accountRepository;

    public LoyaltyService(LoyaltyAccountRepository accountRepository) {
        this.accountRepository = accountRepository;
    }

    @Transactional(readOnly = true)
    public long balance(long customerId) {
        return accountRepository.findByCustomerId(customerId)
                .map(LoyaltyAccount::getPoints)
                .orElse(0L);
    }

    @Transactional
    public void addPoints(long customerId, BigDecimal orderAmount) { //#not-idempotent
        LoyaltyAccount account = accountRepository.findByCustomerId(customerId)
                .orElseThrow(() -> new IllegalStateException("No loyalty account for customer " + customerId));
        long points = orderAmount.divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact();
        account.addPoints(points); //#not-idempotent
    }
}
