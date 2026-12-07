package com.example.wallet;

import jakarta.validation.constraints.NotNull;

public record TransferRequest(
        @NotNull Long fromWalletId, //#ownership
        @NotNull Long toWalletId,
        double amount) { //#negative-amount
}
