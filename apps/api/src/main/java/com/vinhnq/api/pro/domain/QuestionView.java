package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDate;

/** One (day, question, session) row of a user's view history; hashes are truncated for display. */
public record QuestionView(String question, LocalDate day, Instant firstAt, Instant lastAt, int hits,
		String country, String ipHash, String sessionHash) {
}
