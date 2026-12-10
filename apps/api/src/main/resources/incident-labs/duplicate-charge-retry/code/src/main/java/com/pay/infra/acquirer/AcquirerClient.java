package com.pay.infra.acquirer;

/**
 * Client of the card acquirer's API, POST https://api.acquirer.example/v1/charges (authorise + capture in one call).
 * In production this is AcquirerHttpClient (RestTemplate, read timeout 2 s); in the lab the harness plugs in a
 * simulated acquirer, because the sandbox has no network. Read-only.
 *
 * <p>Idempotency (from the acquirer's API docs): the {@code Idempotency-Key} header is required. The first request
 * with a key is processed and its result stored for 24 h; any later request with the same key and the same
 * parameters gets the stored result back ({@code Idempotent-Replayed: true}) and moves no money. The same key with
 * different parameters is rejected with 422 {@code idempotency_key_in_use}. A request with a new key is a new charge.
 *
 * <p>Failures: {@link AcquirerClientException} for 4xx (declined card, invalid request: final, do not retry),
 * {@link AcquirerServerException} for 5xx, {@link AcquirerTimeoutException} when no response arrived within the read
 * timeout. A timeout says nothing about the outcome: the request may never have reached the acquirer, or the card
 * may have been charged and only the response was lost.
 */
public interface AcquirerClient {

	Charge charge(ChargeRequest request);

	/**
	 * Body of POST /v1/charges plus the {@code Idempotency-Key} header. {@code reference} is our order id, printed
	 * on the customer's statement and on the settlement report.
	 */
	record ChargeRequest(String idempotencyKey, String reference, String cardToken, long amount, String currency) {
	}

	/** A captured charge: the money has been taken. */
	record Charge(String id, String reference, long amount, String currency) {
	}

}
