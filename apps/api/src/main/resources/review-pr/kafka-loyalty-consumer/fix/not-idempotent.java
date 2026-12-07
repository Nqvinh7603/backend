@Transactional
public void addPoints(UUID eventId, long customerId, BigDecimal orderAmount) {
    // insert ... on conflict (event_id) do nothing; returns 0 when this event was already applied
    if (processedEvents.insertIfAbsent(eventId) == 0) {
        return;
    }
    LoyaltyAccount account = accountRepository.findByCustomerId(customerId)
            .orElseThrow(() -> new IllegalStateException("No loyalty account for customer " + customerId));
    account.addPoints(orderAmount.divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact());
}

// create table processed_event (event_id uuid primary key, processed_at timestamptz not null default now());
