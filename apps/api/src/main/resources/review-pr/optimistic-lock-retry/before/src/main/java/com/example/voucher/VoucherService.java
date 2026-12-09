package com.example.voucher;

import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VoucherService {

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
        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new VoucherNotFoundException(voucherId));
        voucher.redeemOne();
        Redemption redemption = redemptionRepository.save(new Redemption(voucherId, userId, Instant.now(clock)));
        return RedemptionResponse.from(redemption);
    }
}
