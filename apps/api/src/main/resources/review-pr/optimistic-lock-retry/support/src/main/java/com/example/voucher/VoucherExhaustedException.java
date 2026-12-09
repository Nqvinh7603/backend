package com.example.voucher;

public class VoucherExhaustedException extends RuntimeException {

    public VoucherExhaustedException(Long id) {
        super("Voucher " + id + " has no redemptions left");
    }
}
