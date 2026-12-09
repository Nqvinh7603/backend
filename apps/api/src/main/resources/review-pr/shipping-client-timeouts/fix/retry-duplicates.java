public ShipmentResponse createShipment(ShipmentRequest request) {
    for (int attempt = 1; ; attempt++) {
        try {
            return restClient.post()
                    .uri("/v2/shipments")
                    // Same key on every attempt (and on a double click): the carrier returns the first shipment.
                    .header("Idempotency-Key", request.orderReference())
                    .body(request)
                    .retrieve()
                    .body(ShipmentResponse.class);
        } catch (RestClientException e) {
            if (!isRetryable(e) || attempt == MAX_ATTEMPTS) {
                throw new CarrierUnavailableException(request.orderReference(), e);
            }
            pause(attempt * BACKOFF_MS);
        }
    }
}

private static boolean isRetryable(RestClientException e) {
    if (e instanceof RestClientResponseException r) {
        int status = r.getStatusCode().value();
        return status == 429 || status >= 500;   // 400/401/422 will never succeed
    }
    return e instanceof ResourceAccessException; // I/O error or timeout
}
