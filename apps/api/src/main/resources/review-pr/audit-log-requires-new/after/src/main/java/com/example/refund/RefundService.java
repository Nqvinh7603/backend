package com.example.refund;

import com.example.loyalty.InsufficientPointsException;
import com.example.loyalty.LoyaltyService;
import com.example.wallet.WalletService;
import com.example.wallet.WalletService.WalletFrozenException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RefundService {

    private static final Logger log = LoggerFactory.getLogger(RefundService.class);

    private final RefundRepository refundRepository;
    private final WalletService walletService;
    private final LoyaltyService loyaltyService;
    private final RefundAuditRepository refundAuditRepository;

    public RefundService(RefundRepository refundRepository, WalletService walletService,
                         LoyaltyService loyaltyService, RefundAuditRepository refundAuditRepository) {
        this.refundRepository = refundRepository;
        this.walletService = walletService;
        this.loyaltyService = loyaltyService;
        this.refundAuditRepository = refundAuditRepository;
    }

    @Transactional
    public void approve(long refundId, long adminId) throws WalletFrozenException { //#checked-commit
        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new RefundNotFoundException(refundId));
        try {
            refund.approve(adminId); //#ok-1
            walletService.credit(refund.getCustomerId(), refund.getAmount());
            try {
                loyaltyService.revokePoints(refund.getOrderId());
            } catch (InsufficientPointsException e) { //#swallowed-rollback-only
                log.warn("Points of order {} already spent, refund continues", refund.getOrderId()); //#swallowed-rollback-only
            }
            audit(refundId, adminId, RefundAudit.Outcome.APPROVED, null);
        } catch (RuntimeException e) {
            audit(refundId, adminId, RefundAudit.Outcome.FAILED, e.getMessage()); //#self-invocation
            throw e;
        }
    }

    /** Runs in its own transaction so the audit row survives a rollback of the refund. */
    @Transactional(propagation = Propagation.REQUIRES_NEW) //#self-invocation
    public void audit(long refundId, long adminId, RefundAudit.Outcome outcome, String detail) {
        refundAuditRepository.save(new RefundAudit(refundId, adminId, outcome, detail));
    }
}
