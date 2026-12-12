package com.vinhnq.api.bugreport.domain;

import java.time.Instant;
import java.util.List;

/**
 * One report as admins see it (list row and detail). {@code userName} / {@code userEmail}: the member account behind it
 * (null for a guest, or after the account was deleted); {@code email} is the reply address the sender typed.
 */
public record BugReportItem(long id, BugReportKind kind, BugReportStatus status, String message, String expected,
		String steps, String email, Long userId, String userName, String userEmail, String pageUrl, String locale,
		String viewport, String userAgent, String appVersion, List<String> consoleErrors, boolean hasScreenshot,
		String adminNote, Long handledBy, Instant handledAt, Instant createdAt) {

}
