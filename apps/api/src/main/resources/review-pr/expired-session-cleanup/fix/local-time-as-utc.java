private final Clock clock; // Clock.systemUTC() bean in production, a fixed Clock in tests

@Scheduled(cron = "${session.cleanup.cron}")
@Transactional
public void removeExpiredSessions() {
    // An instant is the same everywhere: no wall-clock time, no default time zone involved.
    Instant now = clock.instant();
    int removed = sessionRepository.deleteExpiredBefore(now);
    log.info("Removed {} expired sessions", removed);
}
