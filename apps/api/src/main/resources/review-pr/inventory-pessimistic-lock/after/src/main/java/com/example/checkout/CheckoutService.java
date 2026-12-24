package com.example.checkout;

import com.example.checkout.CheckoutRequest.CartLine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CheckoutService {

    private static final Logger log = LoggerFactory.getLogger(CheckoutService.class);
    private static final int MAX_LOCK_ATTEMPTS = 3;

    private final StockRepository stockRepository;
    private final OrderRepository orderRepository;
    private final PaymentClient paymentClient;

    public CheckoutService(StockRepository stockRepository, OrderRepository orderRepository,
            PaymentClient paymentClient) {
        this.stockRepository = stockRepository;
        this.orderRepository = orderRepository;
        this.paymentClient = paymentClient;
    }

    /**
     * Reserves stock for every cart line and authorizes the payment, all or nothing.
     * Stock rows are locked with SELECT ... FOR UPDATE, so two checkouts can never oversell a SKU.
     */
    @Transactional
    public OrderConfirmation checkout(long customerId, CheckoutRequest request) {
        Order order = Order.pending(customerId);
        for (CartLine line : request.lines()) { //#lock-order-deadlock
            Stock stock = lockStock(line.sku()); //#lock-order-deadlock
            if (stock.getAvailable() < line.quantity()) {
                throw new OutOfStockException(line.sku(), line.quantity(), stock.getAvailable());
            }
            stock.reserve(line.quantity()); //#ok-1
            order.addLine(line.sku(), line.quantity(), stock.getUnitPrice());
        }

        PaymentAuthorization auth = paymentClient.authorize(customerId, order.total(), request.paymentToken()); //#payment-call-holding-locks
        order.markAuthorized(auth.id());
        Order saved = orderRepository.save(order);
        log.info("Order {} placed for customer {}: {} lines, total {}",
                saved.getId(), customerId, request.lines().size(), saved.total());
        return new OrderConfirmation(saved.getId(), saved.total(), auth.id());
    }

    /** Locks the stock row; retries a few times when the database reports a lock conflict. */
    private Stock lockStock(String sku) {
        for (int attempt = 1; ; attempt++) {
            try {
                return stockRepository.findBySkuForUpdate(sku)
                        .orElseThrow(() -> new UnknownSkuException(sku));
            } catch (PessimisticLockingFailureException e) { //#retry-inside-transaction
                if (attempt == MAX_LOCK_ATTEMPTS) { //#retry-inside-transaction
                    throw e;
                }
                log.warn("Lock conflict on SKU {}, retrying ({}/{})", sku, attempt, MAX_LOCK_ATTEMPTS);
            }
        }
    }
}
