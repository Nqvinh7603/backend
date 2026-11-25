---
title: "Pagination and dynamic filters in Spring: Pageable, Page, Slice and JPA Specifications"
description: "Paginating with Pageable and @PageableDefault, Page versus Slice, zero- or one-based pages, capping size and rejecting unknown sort fields; filtering products by brand, purpose and price range with Specifications and the JPA metamodel; grouping OR correctly, keeping filters in the URL, and the LIKE, count-query and fetch-join traps. With a Spring Boot 3 lab verified by tests."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-data-jpa, pagination, specification, criteria-api, spring-mvc]
---

> **Spring MVC end to end** series: [1. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · [2. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · **3. Pagination and dynamic filters**

A product list must fetch only one page of data and filter by whatever combination of criteria the user ticks. This post uses `Pageable` for pagination and `Specification` for a dynamic `WHERE` clause. The goal: `/products?factory=APPLE,DELL&price=10-15-trieu&page=2&sort=price,desc` without 400 errors, without user-controlled sort columns, and without loading the whole table into memory.

:::summary
- The controller takes a `Pageable` (`page` counts **from 0**, `size`, `sort`); the repository returns a `Page<T>`. Cap `size` with `max-page-size`.
- `Page` runs an extra `count(*)`; `Slice` fetches `size + 1` rows, cheaper for "load more".
- A `Specification<T>` is one piece of `WHERE` (a `Predicate`); combine with `Specification.allOf(...)`, and `null` pieces are skipped.
- Several price ranges must be **OR-ed together** first, then AND-ed: `(r1 OR r2) AND factory IN (...)`.
- Trap #1: `sort` and filter values come straight from the URL. Accept only allowlisted columns and price ranges defined in an enum.

**Picture it:** `Pageable` is the page number and lines per page of a phone book; `Specifications` are transparent filter sheets stacked on top, and any sheet you don't need is pulled out.
:::

**At a glance:**

```mermaid
flowchart LR
  A["URL: page, size, sort, filters"] --> B["Controller: Pageable + filter"]
  B --> C["Whitelist sort, price enum"]
  C --> D["Specification.allOf"]
  D --> E["(price1 OR price2) AND brand"]
  E --> F{"Need total count?"}
  F -->|"Yes"| G["Page: extra count(*)"]
  F -->|"Load more"| H["Slice: fetch size + 1"]
```

::::sheet
### Paging with OFFSET and LIMIT
Loading the whole table to show 12 products wastes RAM and bandwidth. Paging fetches one page: **`LIMIT`** is the row count, **`OFFSET`** the rows to skip.

- Page `n` of size `size`: `OFFSET = (n - 1) × size`
- Page 3, size 10: skip 20 rows
- Page info lives in the query string, so links can be bookmarked
- A large OFFSET still reads every skipped row

### Pageable, Page and Slice
Declare a **`Pageable`** controller parameter and Spring reads `page`, `size` and `sort`. `Pageable` counts pages **from 0**.

| Type | SQL run | Use when |
| --- | --- | --- |
| `Page<T>` | page + `count(*)` | you need page numbers |
| `Slice<T>` | fetch `size + 1` rows | a "load more" button |
| `List<T>` | page only | you handle navigation |

### Guard what comes from the URL
`size`, `sort` and filter values all come from outsiders. Cap `size` with `max-page-size` and filter sort columns through an **allow-list**.

```java
Set<String> SORTABLE = Set.of("price", "name", "id");
Sort sort = Sort.by(p.getSort().stream()
    .filter(o -> SORTABLE.contains(o.getProperty()))
    .toList());
```

### Specification builds a dynamic WHERE
A **`Specification<T>`** is one piece of `WHERE`. One function per criterion, returning `null` when empty; `Specification.allOf` skips `null` pieces.

```mermaid
flowchart TD
  F["ProductFilter from the URL"] --> A["factoryIn(f)"]
  F --> B["priceInAnyRange(r)"]
  F --> C["nameContains(q)"]
  A --> M["Specification.allOf"]
  B --> M
  C --> M
  M --> R["findAll(spec, pageable)"]
```

### Parentheses around price ranges
Several price ranges must be **ORed inside one Specification**, then ANDed with the brand. Get the order wrong and you get every product over 20 million from every brand.

```sql
where p.factory in (?, ?)
  and (p.price between ? and ? or p.price >= ?)
```

### Remember
- URLs counting from 1: enable `one-indexed-parameters`.
- Price ranges are an enum; drop unknown slugs.
- `Product_` metamodel: renaming a field breaks compilation.
- A 1-n join needs `distinct` or products repeat.
### Interview points
- `Page` vs `Slice`? → Page adds `count(*)`, Slice fetches `size + 1`.
- Why allow-list sort columns? → Unknown columns cause 500s or probe sensitive fields.
- Deep OFFSET is slow, now what? → Switch to keyset pagination.
### Common mistakes
- A required `@RequestParam int page`: no `?page=` means a 400.
- Page links that drop the user's ticked filters.
- `LIKE '%keyword%'` can't use a B-tree index.
::::

## 1. Why paginate, and what OFFSET/LIMIT do

**Key idea:** don't load a whole table to show 12 products; fetch one page with `LIMIT` (how many rows) and `OFFSET` (how many to skip).

For page `n` (1-based): `OFFSET = (n - 1) × size`. The page lives in the query string, so bookmarks and the Back button work.

:::pitfall[A large OFFSET still reads every skipped row]{level=mid}
`OFFSET 100000 LIMIT 12` still reads and discards the first 100,000 rows; a row inserted between two clicks makes the next page repeat one. For infinite feeds or export APIs use keyset pagination (`WHERE id < :lastId ORDER BY id DESC LIMIT 12`). For a list with page numbers OFFSET is fine.
:::

::::deep[The pagination SQL Hibernate generates, and keyset]
- Page 3 with size 10 skips 20 rows; shared links land on the right page too. Hibernate 6 on H2 generates `offset ? rows fetch first ? rows only`; on MySQL/PostgreSQL it's `limit ? offset ?`. Page 1 skips 0 rows.
- Loading the whole table wastes memory, bandwidth and time, and gets worse as data grows.
- The query string is the part of the URL after `?`, `key=value` pairs joined by `&`; that gives each page its own link.
- `OFFSET 100000` doesn't jump to row 100,001; deep pages get slower. Keyset is measured and explained in [database part 3](/en/posts/database-phan-3). A product list can stay on OFFSET since hardly anyone clicks through to page 500.
::::

## 2. Pageable, Page and Slice in Spring Data

**Key idea:** the repository extends `JpaRepository` (which already includes `PagingAndSortingRepository`); declare a `Pageable` parameter and Spring builds it, and `findAll` returns a `Page<T>`.

```java
@GetMapping({"/", "/products"})
String list(@ModelAttribute("filter") ProductFilter filter,
            @PageableDefault(size = 12, sort = "id") Pageable pageable, Model model) {
    model.addAttribute("page", service.search(filter, safeSort(pageable)));
    return "products/list";
}
```

| Type | SQL it runs | Use it when |
| --- | --- | --- |
| `Page<T>` | the page query + `select count(*)` | you need a 1 2 3 ... page bar |
| `Slice<T>` | one query for `size + 1` rows | "load more", infinite scroll |
| `List<T>` + `Pageable` | just the page query | you handle navigation yourself |

The view uses `getContent()`, `getNumber()` (0-based), `getTotalPages()`, `hasNext()`, `hasPrevious()`.

:::pitfall[A required @RequestParam int page turns the page into a 400]{level=junior}
`@RequestParam("page") int page`: a missing `?page=` gives `400 Required parameter 'page' is not present`. `@RequestParam(defaultValue = "1")` still breaks on `?page=abc` or `?page=0`. With a `Pageable`, a missing parameter uses the `@PageableDefault` and a non-numeric value is ignored.
:::

::::deep[One-indexed pages, max-page-size, and how Spring skips the count query]
More on the `@RequestParam` trap: clicking a menu link to `/admin/product` (no `?page=`) gives the 400; `?page=-5` builds an invalid `PageRequest`. The test `pageParamOptionalOneBasedAndCapped` sends `page=abc` and still gets 200. `getContent()` is the rows; from the `Page` the view renders previous/next buttons and marks the current page `active`. A `Slice` only needs to know whether there's more.

```properties
spring.data.web.pageable.one-indexed-parameters=true   # ?page=1 is the first page in URLs
spring.data.web.pageable.max-page-size=50              # ?size=100000 is lowered to 50
spring.data.web.pageable.default-page-size=20          # when there's no @PageableDefault
```

`one-indexed-parameters` changes only the **URL**. Internally, `Pageable.getPageNumber()` and `Page.getNumber()` still count from 0, so the view adds 1 when printing page numbers (`${i == page.number + 1}`). Lab tests: nothing passed → `number = 0`, `size = 12`; `?page=2` → `number = 1`; `?size=100000` → `size = 50`.

Without a size cap, `?size=1000000` is a "dump the table" command anyone can send.

Spring Data doesn't always run the count. When the first page already holds fewer rows than `size`, it knows the total without counting (`PageableExecutionUtils`). With `spring.jpa.show-sql=true` on the lab's filter tests, 10 page queries ran but only 4 `select count(p1_0.id) from product p1_0`, because the other filters returned fewer than 12 rows.

A UI bug on empty tables: the loop that prints page numbers runs from 1 to `totalPages`, and with `totalPages = 0` JSP throws `'end' < 0`. In Thymeleaf, `#numbers.sequence(1, 0)` doesn't fail but counts **down** to 1, 0. Wrap the page bar in `th:if="${page.totalPages > 1}"` and show "No data" when `page.empty`.
::::

## 3. Safe sorting and links that keep the filters

**Key idea:** `?sort=price,desc` lets the user pick the `ORDER BY` column, so filter it through an allowlist before it reaches the repository.

```java
private static final Set<String> SORTABLE = Set.of("price", "name", "id");

static Pageable safeSort(Pageable p) {
    Sort sort = Sort.by(p.getSort().stream().filter(o -> SORTABLE.contains(o.getProperty())).toList());
    return PageRequest.of(p.getPageNumber(), p.getPageSize(), sort.isUnsorted() ? Sort.by("id") : sort);
}
```

An unknown column (`?sort=passwordHash`) either throws `PropertyReferenceException` as a 500, or lets outsiders probe a sensitive field. Always end with `id` so the order is stable across pages.

Links to other pages must **keep the filters**; changing a filter goes back to page 1. Thymeleaf: `@{/products(page=${i}, factory=${filter.factory}, price=${filter.price}, sort=${param.sort})}`.

::::deep[Sorting isn't classic SQL injection, and percent-encoding]
- Spring Data turns `sort` into a `Sort` and doesn't paste the raw string into SQL, so this isn't classic SQL injection. The allowlist stops both the 500 and the probing.
- A link with only `?page=3` loses every ticked box. The Thymeleaf expression above rebuilds the query string; null values are dropped.
- URLs showing `%2C` instead of a comma are normal: the browser encodes special characters (percent-encoding), and Spring decodes them before binding.
::::

## 4. Ways to write filter queries

**Key idea:** query methods and JPQL suit fixed conditions; when the conditions depend on what the user ticks, build the `WHERE` at runtime.

| Approach | Fits when |
| --- | --- |
| Query method, `@Query` JPQL | Fixed conditions |
| Criteria API | Fully dynamic, but long |
| **Specification** | Dynamic filters on one entity |
| QueryDSL | Many type-safe dynamic queries |

::::deep[The full table, and Specifications in the earlier JPA post]
| Approach | Example | Fits when | Where it hurts |
| --- | --- | --- | --- |
| Query method | `findByFactoryInAndPriceBetween` | 1-2 fixed conditions | 3 optional criteria = 2³ = 8 methods |
| `@Query` JPQL | `where (:f is null or p.factory in :f)` | fixed conditions, joins | the `is null or` trick hurts plans, hard to read |
| Criteria API | `cb.and(...)` with `EntityManager` | fully dynamic | long and repetitive |
| **Specification** | `allOf(factoryIn(f), priceAtLeast(min))` | dynamic filters on one entity | awkward for complex joins and projections |
| QueryDSL | `product.factory.in(f).and(...)` | many type-safe dynamic queries | extra library and code generation step |

Specifications are Criteria in small pieces. [JPA part 2](/en/posts/orm-va-jpa-phan-2) already has a short Specification example and compares JPQL with native queries.
::::

## 5. Specifications and the JPA metamodel

**Key idea:** a `Specification<T>` is a function `(root, query, cb) -> Predicate`; the repository also extends `JpaSpecificationExecutor<T>` to get `findAll(spec, pageable)`.

The `Predicate` here is `jakarta.persistence.criteria.Predicate` (a `WHERE` expression that runs in the database), not `java.util.function.Predicate`.

```java
public static Specification<Product> factoryIn(Collection<String> factories) {
    if (factories == null || factories.isEmpty()) return null;      // no filter
    return (root, query, cb) -> root.get(Product_.factory).in(factories);
}

public static Specification<Product> priceAtLeast(BigDecimal min) {
    if (min == null) return null;
    return (root, query, cb) -> cb.greaterThanOrEqualTo(root.get(Product_.price), min);
}

// ProductService
Specification<Product> spec = Specification.allOf(
        nameContains(f.q()), factoryIn(f.factory()), targetIn(f.target()),
        priceAtLeast(f.minPrice()), priceAtMost(f.maxPrice()), priceInAnyRange(f.priceRanges()));
return products.findAll(spec, pageable);
```

`Product_` is the **metamodel**, generated at compile time: renaming the `price` field breaks the filter code at compile time, instead of `root.get("price")` failing at runtime.

:::pitfall[Declaring hibernate-jpamodelgen as a dependency with a hard-coded version]{level=mid}
Don't add `hibernate-jpamodelgen:6.4.1.Final` to `<dependencies>`: a hard-coded version drifts from Spring Boot's Hibernate, and some IDEs don't run the processor, so `Product_` never appears. Declare it in `annotationProcessorPaths` with `${hibernate.version}`.
:::

::::deep[pom.xml for the metamodel and the lab's full Specification set]
- `root` is the entity being queried, `cb` (CriteriaBuilder) builds conditions, `query` is for changing the whole statement (distinct, group by).
- `java.util.function.Predicate` is a Java function returning `boolean`; same name, entirely different thing.
- `Product_` is generated by an annotation processor, with a type-safe field per attribute (`Product_.price` is a `SingularAttribute<Product, BigDecimal>`).
- The beginner version declares jpamodelgen with `provided` scope. `annotationProcessorPaths` lives in the `maven-compiler-plugin`, and `${hibernate.version}` is supplied by the Boot parent. Since Hibernate 6.3 the new artifact is `hibernate-processor`; `hibernate-jpamodelgen` is still published for compatibility.

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-compiler-plugin</artifactId>
  <configuration>
    <annotationProcessorPaths>
      <path>
        <groupId>org.hibernate.orm</groupId>
        <artifactId>hibernate-jpamodelgen</artifactId>
        <version>${hibernate.version}</version>   <!-- 6.6.x with Spring Boot 3.5 -->
      </path>
    </annotationProcessorPaths>
  </configuration>
</plugin>
```

The generated class lands in `target/generated-sources/annotations/.../Product_.java`.

```java
public final class ProductSpecs {
    public static Specification<Product> nameContains(String q) {
        if (q == null || q.isBlank()) return null;
        String pattern = "%" + q.trim().toLowerCase() + "%";
        return (root, query, cb) -> cb.like(cb.lower(root.get(Product_.name)), pattern);
    }
    public static Specification<Product> targetIn(Collection<String> targets) { /* like factoryIn */ }
    public static Specification<Product> priceAtMost(BigDecimal max) { /* lessThanOrEqualTo */ }

    /** (r1 OR r2 OR ...), then AND-ed with the other criteria. */
    public static Specification<Product> priceInAnyRange(List<PriceRange> ranges) {
        if (ranges == null || ranges.isEmpty()) return null;
        return (root, query, cb) -> {
            var price = root.get(Product_.price);
            Predicate[] ors = ranges.stream()
                    .map(r -> r.max() == null ? cb.greaterThanOrEqualTo(price, r.min()) : cb.between(price, r.min(), r.max()))
                    .toArray(Predicate[]::new);
            return cb.or(ors);
        };
    }
}
```

`Specification.allOf` (Spring Data 3.x) skips `null` elements, so each function returning `null` for an empty parameter is enough; the service needs no `if`s. The older `Specification.where(a).and(b)` also accepts nulls.
::::

## 6. Lab: filtering products by brand, purpose and price range

**Key idea:** collect the query string into a `ProductFilter` record, map price-range slugs to an enum, make each criterion one Specification, combine with `allOf`; the price ranges are OR-ed inside **one** Specification, so the parentheses are always right.

The task: `/products` supports

1. `minPrice`, `maxPrice`: minimum and maximum price.
2. `factory=APPLE` or `factory=APPLE,DELL`: one or more brands (an `IN` condition).
3. `target=GAMING,VAN-PHONG`: intended use, several values.
4. `price=10-15-trieu,tren-20-trieu`: one or more fixed price ranges.
5. `q=tuf`: search by name; everything combines with `page` and `sort`.

```java
/** Spring splits "APPLE,DELL" into a List<String> when binding. */
public record ProductFilter(String q, List<String> factory, List<String> target,
                            BigDecimal minPrice, BigDecimal maxPrice, List<String> price) {
    public List<PriceRange> priceRanges() {
        return price == null ? List.of() : price.stream().map(PriceRange::fromSlug).flatMap(Optional::stream).toList();
    }
}

public enum PriceRange {
    UNDER_10M("duoi-10-trieu", 0, 10_000_000L),
    FROM_10_TO_15M("10-15-trieu", 10_000_000L, 15_000_000L),
    FROM_15_TO_20M("15-20-trieu", 15_000_000L, 20_000_000L),
    OVER_20M("tren-20-trieu", 20_000_000L, null);
    // slug, min, max, fromSlug(...)
}
```

The SQL Hibernate generates for `?price=10-15-trieu,tren-20-trieu&factory=APPLE,ASUS`:

```sql
select ... from product p1_0
where p1_0.factory in (?,?) and (p1_0.price between ? and ? or p1_0.price>=?)
order by p1_0.id offset ? rows fetch first ? rows only
```

The parentheses around the two ranges are the whole point. One Specification per range chained with `.or()` into a series of `.and()`s easily produces `factory IN (...) AND r1 OR r2`: every product over 20 million from **any** brand.

The test `filterByFactoryListAndPriceRanges` (all green):

| Query | Result |
| --- | --- |
| `factory=APPLE,DELL` | The MacBook and the Dell |
| The two ranges | The MacBook (25M) and the Dell (12M) |
| Adding `factory=APPLE,ASUS` | Only the MacBook |
| `minPrice=16000000&sort=price,desc` | The MacBook, then the Asus |
| Unknown slug `khong-ton-tai` | Ignored, only `q=tuf` applies |

:::pitfall[Parsing price ranges from URL strings with split and parseInt]{level=mid}
Slugs like `10-toi-15-trieu` and `16-toi-20trieu` cut apart for their numbers break on an inconsistent slug, leave a 15–16 million gap, and let anyone send `1-toi-999999999999-trieu`. Treat the slug as a **key** looked up in an enum: unknown slugs are dropped.
:::

:::pitfall[LIKE '%keyword%' can't use a B-tree index]{level=mid}
`lower(name) like '%tuf%'` has a leading wildcard, so it scans the table. For millions of rows you need a full-text index, trigrams (`pg_trgm` with GIN) or Elasticsearch. The lab doesn't escape `%` and `_`, so `q=%` matches every row.
:::

::::deep[Count queries, fetch joins and DISTINCT when a Specification joins]
More on the two traps above:

- The SQL is taken from the log during the test run. The order of chaining `.or()`/`.and()` decides the result.
- With slugs as keys the server defines the ranges: URLs stay SEO-friendly, and the input becomes a finite set. An inconsistent slug means, say, a missing dash.
- LIKE: the database can't use a B-tree index on `name`; fine for a few thousand products. See [the indexing post](/en/posts/elasticsearch-indexing-co-ban). Escape `%` and `_`, or use `cb.like(expr, pattern, '\\')` with an escaped pattern.

When filtering by a child table (say, products with at least one 5-star review), the Specification must join:

```java
static Specification<Product> hasRatingAtLeast(int stars) {
    return (root, query, cb) -> {
        query.distinct(true);                        // a 1-n join repeats a product per matching row
        Join<Product, Review> r = root.join(Product_.reviews);
        return cb.greaterThanOrEqualTo(r.get(Review_.stars), stars);
    };
}
```

(This snippet was **not run**: the lab has no `Review` entity.)

Three things to know:

- **A 1-n join multiplies rows**: without `distinct`, a product with 3 matching reviews shows up 3 times on the page and the total is wrong.
- **Fetch join in a Specification + pagination**: `root.fetch(...)` makes Hibernate paginate in memory (warning HHH90003004, as in [part 2](/en/posts/gio-hang-va-dat-hang-spring)). The count query Spring Data derives from the same Specification fails because a count can't fetch. If you must fetch, check `query.getResultType()` and fetch only when it isn't `Long` (the count query).
- **Projections for list pages**: the lab's `Product` entity has a `@Lob detailDesc` column, and the page query selects it. A list page needs only name, price and image; use an interface projection or DTO (Spring Data 3.x has `findBy(spec, q -> q.as(ProductCard.class).page(pageable))`, not run in the lab) to avoid shipping long text over the wire.
::::

## Remember

- [ ] Take a `Pageable` instead of `@RequestParam int page`; internally pages count from 0.
- [ ] `Page` when you need total pages, `Slice` for "load more", keyset for deep pages.
- [ ] One Specification per criterion, returning `null` when empty, combined with `allOf`.
- [ ] OR the price ranges inside one Specification so the parentheses are right.
- [ ] Bound three URL inputs: `size`, `sort`, filter values.
- [ ] Watch for a leading-wildcard LIKE and fetch joins with pagination.

## Useful phrases for interviews

- "I take a Pageable instead of a raw page parameter, so missing or invalid values fall back to defaults."
- "Pageable is zero-based internally; one-indexed parameters only change the URL."
- "Page costs an extra count query; Slice just fetches one more row."
- "Deep offsets get slower, so for infinite scroll I'd switch to keyset pagination."
- "Sort fields go through an allowlist before they reach the repository."
- "Each filter is a small specification, and null pieces are simply skipped by allOf."
- "The price ranges are OR-ed inside one specification, so the parentheses are always right."
- "The generated metamodel makes attribute names type-safe."
- "A leading wildcard rules out a B-tree index, so large catalogs need trigram or full-text search."
