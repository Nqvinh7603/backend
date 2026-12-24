package com.example.loyalty;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoyaltyService {

    private final LoyaltyAccountRepository accountRepository;
    private final PointsGrantRepository grantRepository;

    public LoyaltyService(LoyaltyAccountRepository accountRepository, PointsGrantRepository grantRepository) {
        this.accountRepository = accountRepository;
        this.grantRepository = grantRepository;
    }

    @Transactional
    public void awardPoints(long customerId, long orderId, long points) {
        LoyaltyAccount account = accountRepository.findByCustomerIdForUpdate(customerId)
                .orElseThrow(() -> new IllegalStateException("No loyalty account for customer " + customerId));
        account.addPoints(points);
        grantRepository.save(new PointsGrant(customerId, orderId, points));
    }
}
