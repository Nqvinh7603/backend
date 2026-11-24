package com.vinhnq.api.shared.domain;

import java.util.List;
import java.util.function.Function;

/** One page of results; {@code page} is 0-based. */
public record PageResult<T>(List<T> items, int page, int size, long total) {

	public <R> PageResult<R> map(Function<T, R> mapper) {
		return new PageResult<>(items.stream().map(mapper).toList(), page, size, total);
	}

}
