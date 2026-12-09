// No @Transactional here: the external call must not hold a DB connection.
public PaymentResponse pay(long userId, String key, PaymentRequest request) {
    IdempotencyRecord record = idempotencyStore.claim(userId, key, hash(request)); // own short tx, commits
    if (record.isCompleted()) {
        return readResponse(record);
    }
    ChargeResult charge = paymentGateway.charge(request.cardToken(), request.amount(), request.currency());
    return paymentRecorder.complete(record.getId(), userId, request, charge); // second short tx:
    // saves Payment and marks the record COMPLETED with the response
}
