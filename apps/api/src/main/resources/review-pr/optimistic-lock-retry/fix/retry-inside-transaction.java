// VoucherService: no @Transactional here. Each attempt runs in a NEW transaction.
public RedemptionResponse redeem(long voucherId, long userId) {
    for (int attempt = 1; ; attempt++) {
        try {
            return transactionTemplate.execute(status -> redeemOnce(voucherId, userId));
        } catch (ObjectOptimisticLockingFailureException e) {
            if (attempt == 3) {
                throw new VoucherBusyException(voucherId); // 409, client may retry later
            }
            sleepWithJitter(attempt); // 20 ms, 40 ms ... plus random
        }
    }
}

// Better for a hot counter: one atomic statement, no version conflicts, no retry.
// @Modifying @Query("update Voucher v set v.remaining = v.remaining - 1 where v.id = :id and v.remaining > 0")
// int decrementIfAvailable(long id);   // 0 rows -> VoucherExhaustedException
