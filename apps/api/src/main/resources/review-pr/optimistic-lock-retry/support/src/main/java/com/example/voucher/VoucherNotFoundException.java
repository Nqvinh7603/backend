package com.example.voucher;

public class VoucherNotFoundException extends RuntimeException {

    public VoucherNotFoundException(long id) {
        super("Voucher " + id + " not found");
    }
}
