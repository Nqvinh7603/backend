package com.vinhnq.api.access.domain;

/**
 * Published inside the transaction of a change to a flag's audience, so another module can react in the same commit
 * (the pro module opens the Max launch offer on the first launch).
 */
public record FlagChanged(Flag flag, Audience before, Audience after, long actorId) {
}
