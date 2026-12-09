package com.example.refund;

import com.example.wallet.WalletService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RefundService {

    private final RefundRepository refundRepository;
    private final WalletService walletService;

    public RefundService(RefundRepository refundRepository, WalletService walletService) {
        this.refundRepository = refundRepository;
        this.walletService = walletService;
    }

    @Transactional
    public void approve(long refundId, long adminId) {
        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new RefundNotFoundException(refundId));
        refund.approve(adminId);
        walletService.credit(refund.getCustomerId(), refund.getAmount());
    }
}
