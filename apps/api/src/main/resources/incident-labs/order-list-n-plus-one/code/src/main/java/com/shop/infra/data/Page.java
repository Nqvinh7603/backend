package com.shop.infra.data;

import java.util.List;
import java.util.function.Function;

/**
 * Lab runtime: Spring Data's {@code Page}: one slice of a sorted result ({@code number} is 0-based) plus the total
 * from the count query. Read-only.
 */
public record Page<T>(List<T> content, int number, int size, long totalElements) {

	public Page {
		content = List.copyOf(content);
	}

	public int totalPages() {
		return size == 0 ? 1 : (int) Math.ceil((double) totalElements / size);
	}

	public <R> Page<R> map(Function<? super T, ? extends R> converter) {
		List<R> mapped = content.stream().<R>map(converter).toList();
		return new Page<>(mapped, number, size, totalElements);
	}

}
