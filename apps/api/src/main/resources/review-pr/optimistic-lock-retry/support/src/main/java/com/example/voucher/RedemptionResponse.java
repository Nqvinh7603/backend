package com.example.voucher;

import java.time.Instant;

public record RedemptionResponse(Long redemptionId, long voucherId, Instant redeemedAt) {

    public static RedemptionResponse from(Redemption redemption) {
        return new RedemptionResponse(redemption.getId(), redemption.getVoucherId(), redemption.getRedeemedAt());
    }
}
