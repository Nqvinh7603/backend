package com.vinhnq.api.access.domain;

import java.time.Instant;

/** One row of {@code feature_flag}. */
public record FlagSetting(Flag flag, Audience audience, String note, String updatedByEmail, Instant updatedAt) {
}
