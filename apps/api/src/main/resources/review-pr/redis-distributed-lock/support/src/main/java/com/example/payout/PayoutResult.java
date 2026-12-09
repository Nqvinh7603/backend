package com.example.payout;

import java.math.BigDecimal;

public record PayoutResult(long merchantId, Status status, BigDecimal amount, String transferId) {

    public enum Status { PAID, NOTHING_TO_PAY, SKIPPED }

    public static PayoutResult paid(long merchantId, BigDecimal amount, String transferId) {
        return new PayoutResult(merchantId, Status.PAID, amount, transferId);
    }

    public static PayoutResult nothingToPay(long merchantId) {
        return new PayoutResult(merchantId, Status.NOTHING_TO_PAY, BigDecimal.ZERO, null);
    }

    public static PayoutResult skipped(long merchantId) {
        return new PayoutResult(merchantId, Status.SKIPPED, BigDecimal.ZERO, null);
    }
}
