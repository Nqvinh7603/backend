package com.example.wallet;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class WalletService {

    private static final Logger log = LoggerFactory.getLogger(WalletService.class);

    private final WalletRepository walletRepository;

    public WalletService(WalletRepository walletRepository) { //#ok-1
        this.walletRepository = walletRepository; //#ok-1
    }

    public void transfer(TransferRequest request) { //#missing-transactional
        Wallet from = walletRepository.findById(request.fromWalletId()) //#ownership
                .orElseThrow(() -> new WalletNotFoundException(request.fromWalletId())); //#ownership
        Wallet to = walletRepository.findById(request.toWalletId())
                .orElseThrow(() -> new WalletNotFoundException(request.toWalletId()));

        from.debit(request.amount());
        walletRepository.save(from); //#missing-transactional
        to.credit(request.amount());
        walletRepository.save(to); //#missing-transactional

        log.info("Transferred {} from wallet {} to wallet {}", request.amount(), from.getId(), to.getId()); //#ok-2
    }
}
