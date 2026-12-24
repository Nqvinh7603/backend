// LoyaltyService: an expected case is a return value, not an exception crossing the tx boundary.
@Transactional
public long revokePoints(long orderId) {
    Optional<PointsGrant> grant = grantRepository.findByOrderId(orderId);
    if (grant.isEmpty()) {
        return 0;
    }
    LoyaltyAccount account = accountRepository.findByCustomerIdForUpdate(grant.get().getCustomerId()).orElseThrow();
    long revoked = Math.min(account.getPoints(), grant.get().getPoints());
    account.removePoints(revoked);
    grantRepository.delete(grant.get());
    return revoked;
}

// RefundService.approve: no try/catch needed.
long revoked = loyaltyService.revokePoints(refund.getOrderId());
