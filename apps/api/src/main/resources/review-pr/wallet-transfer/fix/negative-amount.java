public record TransferRequest(
        @NotNull Long fromWalletId,
        @NotNull Long toWalletId,
        @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount) {
}

// Controller: public void transfer(@Valid @RequestBody TransferRequest request)
// Wallet.debit/credit also throw IllegalArgumentException when amount.signum() <= 0.
