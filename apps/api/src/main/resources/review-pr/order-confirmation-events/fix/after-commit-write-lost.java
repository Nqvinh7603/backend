/**
 * Called from an AFTER_COMMIT listener: the order's transaction is already committed,
 * so this write needs a transaction of its own that really commits.
 */
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void awardForOrder(long customerId, long orderId, BigDecimal orderTotal) {
    long points = orderTotal.divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact();
    ledger.save(new PointsEntry(customerId, orderId, points));
}
