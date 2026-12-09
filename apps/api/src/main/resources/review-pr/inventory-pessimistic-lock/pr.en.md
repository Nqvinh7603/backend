Fixes the overselling seen in the last flash sale: two checkouts could both read `available = 1` for the same SKU and both reserve it. Checkout now locks the stock rows it touches and authorizes the payment in the same transaction, so a cart is either fully reserved and paid or not touched at all.

**Changes**
- `StockRepository.findBySkuForUpdate`: `PESSIMISTIC_WRITE` lookup (`SELECT ... FOR UPDATE`).
- `CheckoutService.checkout`: locks and reserves each cart line, authorizes the payment, saves the order; a declined card or a missing SKU rolls everything back.
- Lock conflicts are retried up to 3 times before failing the request.
- `CheckoutRequest`: validation for cart size, quantity and payment token.

**Testing**
- 50 parallel checkouts for a SKU with 10 units: exactly 10 orders, 40 `OutOfStockException`, stock never negative.
- Declined card: stock unchanged after the rollback.
