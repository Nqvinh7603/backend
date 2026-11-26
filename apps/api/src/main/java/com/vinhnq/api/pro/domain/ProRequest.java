package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** A free "request Pro" application; decided by an admin with {@code members.approve}. */
public record ProRequest(long id, long userId, RequestStatus status, String goal, String profileUrl, String locale,
		Instant createdAt, Instant decidedAt, Long decidedBy, String decisionNote) {
}
