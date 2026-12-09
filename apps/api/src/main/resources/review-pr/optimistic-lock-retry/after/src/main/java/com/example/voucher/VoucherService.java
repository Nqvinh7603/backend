package com.example.voucher;

import java.time.Clock;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VoucherService {

    private static final Logger log = LoggerFactory.getLogger(VoucherService.class);

    private final VoucherRepository voucherRepository;
    private final RedemptionRepository redemptionRepository;
    private final Clock clock;

    public VoucherService(VoucherRepository voucherRepository, RedemptionRepository redemptionRepository, Clock clock) {
        this.voucherRepository = voucherRepository;
        this.redemptionRepository = redemptionRepository;
        this.clock = clock;
    }

    @Transactional
    public RedemptionResponse redeem(long voucherId, long userId) {
        if (redemptionRepository.existsByVoucherIdAndUserId(voucherId, userId)) { //#duplicate-redemption
            throw new AlreadyRedeemedException(voucherId, userId);
        }
        while (true) { //#unbounded-retry
            try {
                Voucher voucher = voucherRepository.findById(voucherId) //#retry-inside-transaction
                        .orElseThrow(() -> new VoucherNotFoundException(voucherId));
                voucher.redeemOne();
                voucherRepository.saveAndFlush(voucher);
                Redemption redemption = redemptionRepository.save(new Redemption(voucherId, userId, Instant.now(clock)));
                return RedemptionResponse.from(redemption);
            } catch (ObjectOptimisticLockingFailureException e) { //#retry-inside-transaction
                log.debug("Version conflict on voucher {}, retrying", voucherId);
            }
        }
    }
}
