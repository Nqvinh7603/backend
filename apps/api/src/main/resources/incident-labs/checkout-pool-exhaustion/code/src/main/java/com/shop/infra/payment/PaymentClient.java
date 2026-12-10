package com.shop.infra.payment;

/**
 * HTTP client of the external payment provider (POST https://api.paygate.example/v2/charges). Blocking: the call
 * returns when the provider answers. Normal latency is ~150 ms; the provider's SLA allows up to 2 s.
 */
public interface PaymentClient {

	PaymentResult charge(String orderId, String customerId, long amountCents);

	/** {@code approved}: the money was taken; otherwise {@code declineReason} says why not. */
	record PaymentResult(boolean approved, String reference, String declineReason) {

		public static PaymentResult approved(String reference) {
			return new PaymentResult(true, reference, null);
		}

		public static PaymentResult declined(String reason) {
			return new PaymentResult(false, null, reason);
		}

	}

}
