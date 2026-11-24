package com.vinhnq.api.contribution.domain;

/** Review queue filters; null means "any". {@code page} is 0-based. */
public record ContributionSearch(ContributionStatus status, ContributionType type, int page, int size) {
}
