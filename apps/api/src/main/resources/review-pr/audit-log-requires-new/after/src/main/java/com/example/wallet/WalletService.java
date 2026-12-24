package com.example.wallet;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WalletService {

    private final WalletRepository walletRepository;

    public WalletService(WalletRepository walletRepository) {
        this.walletRepository = walletRepository;
    }

    @Transactional
    public void credit(long customerId, BigDecimal amount) throws WalletFrozenException { //#checked-commit
        Wallet wallet = walletRepository.findByCustomerIdForUpdate(customerId)
                .orElseThrow(() -> new IllegalStateException("No wallet for customer " + customerId));
        if (wallet.isFrozen()) {
            throw new WalletFrozenException(customerId);
        }
        wallet.add(amount);
    }

    /** Checked on purpose: every caller has to decide what a frozen wallet means for it. */
    public static class WalletFrozenException extends Exception { //#checked-commit

        public WalletFrozenException(long customerId) {
            super("Wallet of customer " + customerId + " is frozen");
        }
    }
}
