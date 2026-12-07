package com.example.loyalty;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoyaltyService {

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
}
