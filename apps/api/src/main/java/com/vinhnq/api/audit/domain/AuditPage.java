package com.vinhnq.api.audit.domain;

import java.util.List;

/** Newest first; pass {@code nextBefore} as {@code before} for the next page (null when there is none). */
public record AuditPage(List<AuditEntry> items, Long nextBefore) {
}
