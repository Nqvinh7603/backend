// UserSessionRepository: one DELETE in the database, nothing loaded into the JVM.
// Needs an index: create index idx_user_session_expires_at on user_session (expires_at);
@Modifying
@Query("delete from UserSession s where s.expiresAt < :now")
int deleteExpiredBefore(@Param("now") Instant now);

// SessionCleanupJob
@Scheduled(cron = "${session.cleanup.cron}")
@Transactional
public void removeExpiredSessions() {
    int removed = sessionRepository.deleteExpiredBefore(clock.instant());
    log.info("Removed {} expired sessions", removed);
}
