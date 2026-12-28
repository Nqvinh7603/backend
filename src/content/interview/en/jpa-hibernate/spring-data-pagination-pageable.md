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

Spring Data takes a `Pageable` and builds `LIMIT`/`OFFSET`. Returning `Page` runs an extra `COUNT` for the total; returning `Slice` only tells you whether a next page exists.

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

## 1. How `Pageable` turns `page` and `size` into `OFFSET`

The client calls `/products?page=2&size=10`. Spring counts from 0, so this is the third page and the DB has to skip the first 2 × 10 = 20 rows. The controller just declares a `Pageable` parameter; if the client sends nothing, it gets 20 rows sorted by `createdAt`:

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
    return productService.search(pageable);   // ?page=0&size=20&sort=price,asc
}
```

## 2. When to return `Page` and when to return `Slice`

An admin table that shows "page 3 of 52" has to return `Page`, because knowing the total takes a `COUNT(*)`. On a large table that count can be slower than fetching the data.

An infinite feed only needs to know whether there is more, so return `Slice`. Ask for 20 rows and Spring fetches 21; if the 21st is there, `hasNext()` is true. If the screen doesn't show a total, go with `Slice`.

## 3. Add `id` to the sort to avoid repeated rows

Import 500 products in one go and they may share a `createdAt`. The DB promises no order among equal rows, so the query for the first page and the query for the next can arrange them differently. Some rows then appear twice and others never appear. A unique key at the end fixes it:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))
```

## Follow-up questions

- **What do you guard in URL parameters?** Lower `max-page-size` to 100 (the default is 2,000), and allow sorting only by whitelisted columns.
- **Deep pages get slower?** A big `OFFSET` reads and throws away many rows; use keyset pagination.
- **Trap:** If the UI says "page 1" and sends `page=1`, users never see the first page. Subtract 1, or turn on `one-indexed-parameters`.
