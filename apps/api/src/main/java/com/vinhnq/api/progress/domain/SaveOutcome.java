package com.vinhnq.api.progress.domain;

/** Result of an optimistic save: either stored, or the base version was stale. */
public sealed interface SaveOutcome {

	Progress current();

	record Saved(Progress current) implements SaveOutcome {
	}

	record Conflict(Progress current) implements SaveOutcome {
	}

}
