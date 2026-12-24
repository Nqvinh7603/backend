package com.example.auth.session;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class SessionCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(SessionCleanupJob.class);

    private final UserSessionRepository sessionRepository;

    public SessionCleanupJob(UserSessionRepository sessionRepository) {
        this.sessionRepository = sessionRepository;
    }

    @Scheduled(cron = "${session.cleanup.cron}")
    public void removeExpiredSessions() {
        Instant now = LocalDateTime.now().toInstant(ZoneOffset.UTC); //#local-time-as-utc
        List<UserSession> expired = sessionRepository.findAll().stream() //#load-all-sessions
                .filter(session -> session.getExpiresAt().isBefore(now)) //#load-all-sessions
                .toList();
        if (expired.isEmpty()) { //#ok-1
            log.debug("No expired sessions to remove"); //#ok-1
            return; //#ok-1
        }
        sessionRepository.deleteAll(expired); //#load-all-sessions
        log.info("Removed {} expired sessions", expired.size());
    }
}
