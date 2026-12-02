package com.vinhnq.api.acquisition.domain;

/** One row of the admin "Sources" table over a period: unique visitors, sign-ups and members who paid for Pro. */
public record SourceStats(String source, long visitors, long signups, long paid) {
}
