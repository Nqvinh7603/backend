package com.example.voucher;

public class AlreadyRedeemedException extends RuntimeException {

    public AlreadyRedeemedException(long voucherId, long userId) {
        super("User " + userId + " already redeemed voucher " + voucherId);
    }
}
