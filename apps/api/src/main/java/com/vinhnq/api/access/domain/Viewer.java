package com.vinhnq.api.access.domain;

/**
 * Who is looking, as far as an {@link Audience} cares. Implementations may answer {@link #max()} and {@link #pro()}
 * lazily: they need a database read, and most checks never ask.
 */
public interface Viewer {

	/** A guest: no session. */
	Viewer GUEST = new Viewer() {
	};

	default boolean signedIn() {
		return false;
	}

	/** Role OWNER (granted only through OWNER_EMAILS). */
	default boolean owner() {
		return false;
	}

	/** Holds at least one admin permission (any role but MEMBER, unless a custom role has none). */
	default boolean staff() {
		return false;
	}

	/** Has Pro Max now. */
	default boolean max() {
		return false;
	}

	/** Has Pro (or Max) now. */
	default boolean pro() {
		return false;
	}

}
