private static final Duration BANK_TIMEOUT = Duration.ofSeconds(30);
// Longer than the worst case: bank timeout + ledger write + margin.
private static final Duration LOCK_LEASE = Duration.ofSeconds(90);

private PayoutResult doPayOut(long merchantId) {
    BigDecimal amount = ledger.availableBalance(merchantId);
    if (amount.signum() <= 0) {
        return PayoutResult.nothingToPay(merchantId);
    }
    // Same reference until this balance is recorded as paid: if the lock is ever lost and a
    // second replica gets here, the bank rejects the duplicate transfer.
    String reference = ledger.openPayoutReference(merchantId, amount);
    String transferId = bankClient.transfer(merchantId, amount, reference, BANK_TIMEOUT);
    ledger.recordPayout(merchantId, amount, transferId);
    return PayoutResult.paid(merchantId, amount, transferId);
}
