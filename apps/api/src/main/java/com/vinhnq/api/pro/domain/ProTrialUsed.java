package com.vinhnq.api.pro.domain;

/** A member without Pro unlocked a new Pro item with a trial use (once per item and day), in that transaction. */
public record ProTrialUsed(long userId, TrialKind kind, String item) {
}
