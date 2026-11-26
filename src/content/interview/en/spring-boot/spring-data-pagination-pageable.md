---
title: "How does pagination work in Spring Data? How is Page different from Slice?"
level: junior
access: free
order: 260
tags: [pagination, spring-data, pageable]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [jpa-specification-dynamic-filtering, slow-search-pagination-large-table]
---

## Short answer

Pagination relies on `LIMIT` (how many rows) and `OFFSET` (how many to skip): for page `n` (counting from 1) of `size` rows, `OFFSET = (n - 1) × size`, so page 3 with 10 rows per page is `OFFSET 20`. Spring Data takes a `Pageable` (0-based page, size, sort) and generates the matching SQL. A `Page` runs an extra `COUNT` query to know the total pages; a `Slice` fetches only `size + 1` rows to know whether a next page exists, which is cheaper and suits infinite scrolling.

## Deep dive

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt",
                      direction = Sort.Direction.DESC) Pageable pageable) {
    return productService.search(pageable);
}
```

If you write `@RequestParam int page` and the URL has no `page`, Spring returns 400 (`MissingServletRequestParameterException`) because `int` can't be null. Fix: `@RequestParam(defaultValue = "0") int page`, or just use `Pageable`. Also cap the size: `spring.data.web.pageable.max-page-size=100` so nobody calls `size=1000000`.

A `sort` parameter from the URL must be whitelisted: users could sort by an unindexed column (full scan, on-disk sort), by internal fields that shouldn't be exposed, or send an invalid property that throws `PropertyReferenceException` and becomes a 500. Map public names (`price`, `newest`) to real properties.

| | `Page` | `Slice` |
|---|---|---|
| Queries | Data + `COUNT(*)` | Data with `size + 1` |
| Knows the total | Yes | No, only `hasNext()` |
| Suits | Admin tables with page numbers | Feeds, infinite scroll, large tables |

Always end the sort with a unique key (e.g. add `id`), otherwise rows with equal sort values can jump between pages.

## Tips & follow-ups

- Follow-up: why is `COUNT(*)` slow on large tables? It scans most of the index/table on every call.
- Spring Data 3.3+ recommends serialising `PagedModel` instead of returning `PageImpl` directly, for stable JSON.
- Scoring point: large offsets get progressively slower; deep pages should use keyset (seek) pagination.
- **Common misconception:** "Spring Data pages start at 1". They are 0-based by default unless you set `one-indexed-parameters=true`.
