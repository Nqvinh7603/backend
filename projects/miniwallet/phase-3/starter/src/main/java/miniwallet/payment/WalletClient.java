package miniwallet.payment;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * payment không ghi vào bảng của wallet: chỉ gọi API cộng tiền, kèm Idempotency-Key cố định theo giao dịch nạp,
 * nên gọi lại bao nhiêu lần thì ví cũng chỉ cộng một lần.
 */
@Component
public class WalletClient {

	private final RestClient http;

	public WalletClient(RestClient.Builder builder, @Value("${miniwallet.wallet.base-url}") String baseUrl) {
		this.http = builder.baseUrl(baseUrl).build();
	}

	public void credit(long accountId, BigDecimal amount, String idempotencyKey) {
		try {
			http.post()
				.uri("/accounts/{id}/credits", accountId)
				.header("Idempotency-Key", idempotencyKey)
				.body(Map.of("amount", amount.toPlainString()))
				.retrieve()
				.toBodilessEntity();
		}
		catch (RestClientException e) {
			throw new PaymentException(HttpStatus.SERVICE_UNAVAILABLE, "WALLET_UNAVAILABLE", "wallet-service did not confirm the credit: " + e.getMessage());
		}
	}
}
