// CheckoutFacade: no @Transactional here, each step commits on its own
public OrderConfirmation checkout(long customerId, CheckoutRequest request) {
    // tx 1: lock rows in SKU order, reserve, save the order as PENDING, commit (locks released)
    Order order = reservations.reserve(customerId, request);
    PaymentAuthorization auth;
    try {
        // no transaction open, no row locks held during the HTTP call
        auth = paymentClient.authorize(customerId, order.total(), request.paymentToken());
    } catch (RuntimeException e) {
        reservations.release(order.getId()); // tx 2: give the stock back
        throw e;
    }
    reservations.confirm(order.getId(), auth.id()); // tx 3: mark AUTHORIZED
    return new OrderConfirmation(order.getId(), order.total(), auth.id());
}
// A scheduled job releases PENDING reservations older than 15 minutes (crash between steps).
