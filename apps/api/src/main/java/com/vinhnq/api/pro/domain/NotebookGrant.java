package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** A notebook a member owns: how ({@code source} PAYMENT with {@code orderCode}, or MANUAL) and since when. */
public record NotebookGrant(UserRef user, String notebook, String source, String orderCode, String note,
		Instant createdAt) {
}
