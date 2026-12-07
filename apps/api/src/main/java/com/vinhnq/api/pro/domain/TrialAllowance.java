package com.vinhnq.api.pro.domain;

/**
 * What a member without Pro may try each Vietnam day (from {@code app.pro.trial.*}): distinct Pro answers, Pro code
 * exercises, timed mock interviews and Pro posts read in full. Public: the guest paywall quotes these numbers.
 */
public record TrialAllowance(int answersPerDay, int codePerDay, int mocksPerDay, int postsPerDay) {
}
