package com.vinhnq.api.content.domain;

/**
 * A tri-state field of a change: absent (keep what is stored), or present with a value, where a null value clears the
 * override so the item inherits again.
 */
public record Field<T>(boolean present, T value) {

	private static final Field<?> KEEP = new Field<>(false, null);

	@SuppressWarnings("unchecked")
	public static <T> Field<T> keep() {
		return (Field<T>) KEEP;
	}

	public static <T> Field<T> set(T value) {
		return new Field<>(true, value);
	}

	public static <T> Field<T> inherit() {
		return new Field<>(true, null);
	}

	public T applyTo(T current) {
		return present ? value : current;
	}

}
