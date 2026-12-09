String requestHash = sha256(request.cardToken() + "|" + request.amount().toPlainString() + "|" + request.currency());

if (previous.isPresent()) {
    IdempotencyRecord record = previous.get();
    if (!record.getRequestHash().equals(requestHash)) {
        // Same key, different payment: refuse instead of replaying an unrelated response.
        throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Idempotency-Key was already used with a different request");
    }
    return readResponse(record);
}
