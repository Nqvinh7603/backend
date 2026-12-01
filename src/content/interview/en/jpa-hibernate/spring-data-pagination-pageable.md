---
title: "How does pagination work in Spring Data? How is Page different from Slice?"
level: junior
access: free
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
---

## Short answer

Pagination is built on **`LIMIT`** and **`OFFSET`**; Spring Data takes a **`Pageable`** (page **counted from 0**, size, sort) and generates the SQL. **`Page`** runs an extra `COUNT` to know the total pages; **`Slice`** fetches `size + 1` rows to know whether there is a next page.

```mermaid
flowchart TD
  C["request: page 2, size 10"] --> P["Pageable<br/>page counts from 0"]
  P --> S["OFFSET = page × size<br/>LIMIT 10 OFFSET 20"]
  S --> Q{"Return type?"}
  Q -->|"Page"| A["extra COUNT<br/>knows total pages"]
  Q -->|"Slice"| B["fetch size + 1 rows<br/>only knows hasNext"]
```

**3 points to say:**

1. Spring Data **counts pages from 0** (unless `one-indexed-parameters` is on); `Page` has a `COUNT`, **`Slice`** suits feeds and large tables.
2. Guard URL parameters: **`max-page-size`** and a **sort column whitelist**.
3. Always **end the sort with a unique key** (`id`), or rows with equal sort values **jump between pages**.

## 1. How does a controller take a Pageable?

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt",
                      direction = Sort.Direction.DESC) Pageable pageable) {
    return productService.search(pageable);   // GET /products?page=0&size=20&sort=price,asc
}
```

With `@RequestParam int page` and no `page` in the URL you get a **400**, because `int` can't be null. Fix: `defaultValue = "0"`, or take a `Pageable` directly.

## 2. How does Page differ from Slice?

| Criterion | `Page` | `Slice` |
|---|---|---|
| Queries | Data + `COUNT(*)` | Data with `size + 1` rows |
| Knows the total | Yes | No, only `hasNext()` |
| Fits | Admin tables with page numbers | Feeds, infinite scroll, large tables |

## 3. What must you guard against in URL parameters?

- **Huge sizes**: `spring.data.web.pageable.max-page-size=100`, so nobody calls `size=1000000`.
- **Arbitrary sort**: filter with a **whitelist**. Sorting on an unindexed column causes a full scan; internal field names leak; a bad name throws `PropertyReferenceException` as a 500. Map public names (`price`, `newest`) to real properties.

## 4. Why do rows jump between pages?

Rows with **the same sort value** have no fixed order. Always end with a unique key:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))   // stable order
```

## Follow-up questions

- **Why is `COUNT(*)` slow on big tables?** Each call scans most of an index or the table.
- **Any problem returning a `Page` as JSON?** `PageImpl` is an internal type and its JSON can change between versions. Return `new PagedModel<>(page)`, or enable `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)` to keep the `Page` signature.
- **What does a `@Query` with a `JOIN` plus `Pageable` need?** A separate `countQuery` (no join, no fetch); otherwise the count Spring derives can be wrong or fail.
- **Deep pages get slower?** A large offset reads and discards many rows; use keyset (seek) pagination.
- **Trap:** "Spring Data pages start at 1." They start at 0 unless you set `spring.data.web.pageable.one-indexed-parameters=true`.
