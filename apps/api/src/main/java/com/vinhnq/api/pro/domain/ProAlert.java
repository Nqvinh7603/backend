package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDate;

public record ProAlert(long id, UserRef user, AlertKind kind, LocalDate day, String detail, Instant createdAt,
		Instant acknowledgedAt) {
}
