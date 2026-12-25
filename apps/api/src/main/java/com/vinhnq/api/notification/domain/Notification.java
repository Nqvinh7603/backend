package com.vinhnq.api.notification.domain;

import java.time.Instant;

public record Notification(long id, Category category, String kind, String title, String body, String href,
		Instant createdAt, boolean read) {
}
