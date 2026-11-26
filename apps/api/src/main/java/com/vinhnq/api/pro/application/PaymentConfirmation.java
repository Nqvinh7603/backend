package com.vinhnq.api.pro.application;

/**
 * Seam for automatic reconciliation: a bank feed (SePay, Casso… watching the receiving account) reports an incoming
 * transfer, and the matching open order (by memo and exact amount) is confirmed as if an admin had clicked
 * Confirm. Idempotent per {@code providerRef} (the provider's transaction id). Today the only caller is the
 * HMAC-verified webhook stub {@code POST /api/payments/webhook}, off unless PAYMENT_WEBHOOK_ENABLED=true.
 */
public interface PaymentConfirmation {

	Result confirmTransfer(String memo, long amountVnd, String providerRef);

	enum Result {
		/** The order is now confirmed and Pro granted. */
		CONFIRMED,
		/** This transfer (or order) was already confirmed earlier. */
		DUPLICATE,
		/** No open order with this memo and amount; an admin has to look at it. */
		UNMATCHED
	}

}
