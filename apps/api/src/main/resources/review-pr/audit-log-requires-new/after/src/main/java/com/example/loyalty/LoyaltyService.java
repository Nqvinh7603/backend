package com.example.loyalty;

import java.util.Optional;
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

    /** Takes back the points an order earned. Orders that earned nothing are ignored. */
    @Transactional
    public void revokePoints(long orderId) {
        Optional<PointsGrant> grant = grantRepository.findByOrderId(orderId);
        if (grant.isEmpty()) { //#ok-2
            return; //#ok-2
        } //#ok-2
        LoyaltyAccount account = accountRepository.findByCustomerIdForUpdate(grant.get().getCustomerId()).orElseThrow();
        if (account.getPoints() < grant.get().getPoints()) {
            throw new InsufficientPointsException(grant.get().getCustomerId(), grant.get().getPoints()); //#swallowed-rollback-only
        }
        account.removePoints(grant.get().getPoints());
        grantRepository.delete(grant.get());
    }
}
