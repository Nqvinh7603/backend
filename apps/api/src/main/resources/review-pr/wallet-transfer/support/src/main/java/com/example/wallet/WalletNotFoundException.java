package com.example.wallet;

public class WalletNotFoundException extends RuntimeException {

    public WalletNotFoundException(Long id) {
        super("Wallet " + id + " not found");
    }
}
