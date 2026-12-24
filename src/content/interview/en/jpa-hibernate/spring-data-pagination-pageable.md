---
title: "How does pagination work in Spring Data? How is Page different from Slice?"
level: junior
access: pro
order: 410
subtopic: spring-data-queries
tags: [pagination, spring-data, pageable]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [jpa-specification-dynamic-filtering, slow-search-pagination-large-table]
quiz:
  question: "A list API sorts by `createdAt`, and many rows share a `createdAt`. A user sees the same row on page 1 and page 2. How do you fix it?"
  options:
    - "Change the return type from `Page` to `Slice`"
    - "Raise `max-page-size` so there are fewer pages"
    - "Number pages from 1 instead of 0"
    - "Add `id` at the end of the sort so the order is unique"
  answer: 3
  why: "Rows with the same `createdAt` have no fixed order, so each `OFFSET` query may order them differently. Ending the sort with a unique key makes the order stable across pages."
  wrong:
    - "`Slice` only drops the `COUNT` query; it still uses `LIMIT`/`OFFSET` over the same unstable order."
    - "`max-page-size` only caps the page size a client may request; a page boundary can still fall inside rows sharing a `createdAt`."
    - "Page numbering only changes how `OFFSET` is computed; the order among rows with equal `createdAt` is still not fixed."
---

## Short answer

Spring Data takes a **`Pageable`** (page **counted from 0**, size, sort) and builds `LIMIT`/`OFFSET`. **`Page`** adds a `COUNT` for the total; **`Slice`** only knows if a next page exists.

```mermaid
flowchart TD
  C["page 2, size 10"] --> S["LIMIT 10 OFFSET 20"]
  S --> Q{"Return type?"}
  Q -->|"Page"| A["extra COUNT<br/>knows total pages"]
  Q -->|"Slice"| B["fetch size + 1 rows<br/>only hasNext"]
```

**3 points to say:**

1. Spring Data pages are counted from 0.
2. Cap the page size and whitelist sort columns.
3. Always end the sort with a unique key such as `id`.

## 1. How does a controller receive a Pageable?

Like splitting a book into pages: `size` is rows per page, `page` is which page you are on.

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
    return productService.search(pageable);   // ?page=0&size=20&sort=price,asc
}
```

## 2. How do `Page` and `Slice` differ?

| | `Page` | `Slice` |
|---|---|---|
| Queries | data + `COUNT(*)` | data, one extra row |
| Knows the total | yes | no, only `hasNext()` |
| Fits | admin tables with page numbers | feeds, infinite scroll |

## 3. Why does a row show up on two pages?

Rows with **the same sort value** (same `createdAt`) have no fixed order, so each query may order them differently. Add a unique key at the end:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))
```

## Follow-up questions

- **What do you guard in URL parameters?** `max-page-size=100`, and allow sorting only by whitelisted columns.
- **Deep pages get slower?** A big `OFFSET` reads and throws away many rows; use keyset pagination.
- **Trap:** "Spring Data pages start at 1." They start at 0 unless you turn on `one-indexed-parameters`.
