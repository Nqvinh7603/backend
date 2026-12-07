package com.example.wallet;

public class InsufficientBalanceException extends RuntimeException {

    public InsufficientBalanceException(Long walletId, Object amount) {
        super("Wallet " + walletId + " cannot pay " + amount);
    }
}
