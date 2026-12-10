package com.shop.infra.orm;

import java.util.function.Supplier;

/**
 * Lab runtime: what Hibernate puts in a {@code FetchType.LAZY} association (a proxy for {@code @ManyToOne}, a
 * {@code PersistentBag} for {@code @OneToMany}). Nothing is loaded when the entity is read; the FIRST {@link #get()}
 * runs the association's SELECT (one more statement, one more round trip), later calls reuse the result.
 * {@link #loaded} is what JOIN FETCH / {@code @EntityGraph} produce: already initialized, no extra statement. Read-only.
 */
public final class Lazy<T> {

	private final Supplier<T> loader;

	private T value;

	private boolean initialized;

	private Lazy(Supplier<T> loader, T value, boolean initialized) {
		this.loader = loader;
		this.value = value;
		this.initialized = initialized;
	}

	/** Not loaded yet: {@code loader} (one SELECT) runs on first access. */
	public static <T> Lazy<T> of(Supplier<T> loader) {
		return new Lazy<>(loader, null, false);
	}

	/** Already fetched together with the owner. */
	public static <T> Lazy<T> loaded(T value) {
		return new Lazy<>(null, value, true);
	}

	public T get() {
		if (!initialized) {
			value = loader.get();
			initialized = true;
		}
		return value;
	}

	/** {@code Hibernate.isInitialized(...)} */
	public boolean isInitialized() {
		return initialized;
	}

}
