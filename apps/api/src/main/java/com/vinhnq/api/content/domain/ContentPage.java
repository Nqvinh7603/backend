package com.vinhnq.api.content.domain;

import java.util.List;

/** One keyset page; {@code next} is null on the last page. {@code total} counts every row matching the filters. */
public record ContentPage(List<ContentRow> items, ContentCursor next, long total) {
}
