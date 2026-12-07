package com.vinhnq.api.contribution.domain;

/** What the submission form needs: current terms version, default credit ("Duy N."), and the pending limit. */
public record ProgramInfo(String termsVersion, String defaultCredit, int pending, int maxPending, int rewardDays) {
}
