private static final int MAX_ATTEMPTS = 3;

// Outside any transaction: bounded attempts, exponential backoff with jitter.
for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
        return transactionTemplate.execute(status -> redeemOnce(voucherId, userId));
    } catch (ObjectOptimisticLockingFailureException e) {
        long backoffMs = (10L << attempt) + ThreadLocalRandom.current().nextLong(10);
        Thread.sleep(backoffMs);
    }
}
throw new VoucherBusyException(voucherId); // 409: tell the client to retry later
