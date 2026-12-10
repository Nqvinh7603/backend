package com.pay;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerServerException;
import com.pay.infra.acquirer.AcquirerTimeoutException;
import com.pay.infra.retry.RetryTemplate;
import com.pay.payment.OrderRepository;
import com.pay.payment.PaymentController;
import com.pay.payment.PaymentService;
import java.util.List;

/**
 * Wiring of payment-service, as Spring would do it from application.yml:
 *
 * <pre>
 * acquirer:
 *   base-url: https://api.acquirer.example
 *   read-timeout: 2s             # acquirer SLA: p99 under 1.2 s
 *   retry:
 *     max-attempts: 3            # first call + 2 retries
 *     initial-backoff: 200ms
 *     multiplier: 2
 *     retry-on: [ResourceAccessException, HttpServerErrorException]   # timeouts, I/O errors, 5xx; never 4xx
 * </pre>
 * Read-only: timeouts and the retry policy are owned by the platform team, not by this fix.
 */
public final class PaymentApplication {

	public static final long READ_TIMEOUT_MS = 2000;

	public static final int MAX_ATTEMPTS = 3;

	public static final long INITIAL_BACKOFF_MS = 200;

	public static final int BACKOFF_MULTIPLIER = 2;

	public record Running(OrderRepository orders, RetryTemplate retry, PaymentController controller) {
	}

	private PaymentApplication() {
	}

	public static Running start(AcquirerClient acquirer) {
		OrderRepository orders = new OrderRepository();
		RetryTemplate retry = new RetryTemplate(MAX_ATTEMPTS, INITIAL_BACKOFF_MS, BACKOFF_MULTIPLIER,
				List.of(AcquirerTimeoutException.class, AcquirerServerException.class));
		PaymentService payments = new PaymentService(orders, acquirer, retry);
		return new Running(orders, retry, new PaymentController(payments));
	}

}
