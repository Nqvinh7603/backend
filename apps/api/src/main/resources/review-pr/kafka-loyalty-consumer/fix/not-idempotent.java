// LoyaltyAccountRepository
@Modifying
@Query("update LoyaltyAccount a set a.points = a.points + :delta where a.customerId = :customerId")
int addPoints(@Param("customerId") long customerId, @Param("delta") long delta);

// LoyaltyService
@Transactional
public void addPoints(UUID eventId, long customerId, BigDecimal orderAmount) {
    // insert ... on conflict (event_id) do nothing; returns 0 when this event was already applied
    if (processedEvents.insertIfAbsent(eventId) == 0) {
        return;
    }
    long points = orderAmount.divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact();
    // Atomic increment in the database: concurrent events for one customer cannot overwrite each other.
    if (accountRepository.addPoints(customerId, points) == 0) {
        throw new IllegalStateException("No loyalty account for customer " + customerId);
    }
}

// create table processed_event (event_id uuid primary key, processed_at timestamptz not null default now());
