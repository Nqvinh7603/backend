---
title: "Phân trang và lọc động trong Spring: Pageable, Page, Slice và JPA Specification"
description: "Phân trang với Pageable và @PageableDefault, Page so với Slice, page bắt đầu từ 0 hay 1, chặn size và sort lạ; lọc sản phẩm theo hãng, mục đích, khoảng giá bằng Specification và JPA metamodel; gộp OR đúng cách, giữ filter trên URL, và các bẫy LIKE, count query, fetch join. Kèm lab Spring Boot 3 chạy bằng test."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-data-jpa, pagination, specification, criteria-api, spring-mvc]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · [2. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · **3. Phân trang và lọc động**

Trang danh sách sản phẩm phải chỉ lấy một trang dữ liệu, và lọc theo bất kỳ tổ hợp tiêu chí nào người dùng tick. Bài này dùng `Pageable` cho phân trang và `Specification` cho điều kiện `WHERE` động. Đích đến: trang `/products?factory=APPLE,DELL&price=10-15-trieu&page=2&sort=price,desc` không lỗi 400, không SQL injection qua tham số sort, không tải cả bảng vào RAM.

:::summary
- Controller nhận `Pageable` (`page` đếm **từ 0**, `size`, `sort`); repository trả `Page<T>`. Chặn `size` bằng `max-page-size`.
- `Page` chạy thêm `count(*)`; `Slice` chỉ lấy `size + 1` dòng, rẻ hơn cho nút "xem thêm".
- `Specification<T>` là một mảnh `WHERE` (một `Predicate`); ghép bằng `Specification.allOf(...)`, mảnh `null` bị bỏ qua.
- Nhiều khoảng giá phải **OR với nhau** trước, rồi mới AND: `(r1 OR r2) AND factory IN (...)`.
- Bẫy số 1: `sort` và giá trị lọc đi thẳng từ URL. Chỉ nhận cột trong danh sách trắng và khoảng giá có trong enum.

**Hình dung:** `Pageable` là số trang và số dòng mỗi trang của một cuốn danh bạ; `Specification` là những tấm lọc trong suốt chồng lên nhau, tấm nào không dùng thì rút ra.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A["URL: page, size, sort, lọc"] --> B["Controller: Pageable + filter"]
  B --> C["Whitelist cột sort, enum giá"]
  C --> D["Specification.allOf"]
  D --> E["(giá1 OR giá2) AND hãng"]
  E --> F{"Cần tổng số dòng?"}
  F -->|"Có"| G["Page: thêm count(*)"]
  F -->|"Xem thêm"| H["Slice: lấy size + 1"]
```

::::sheet
### Phân trang bằng OFFSET và LIMIT
Lấy cả bảng để hiện 12 sản phẩm là phí RAM và băng thông. Phân trang lấy đúng một trang: **`LIMIT`** là số dòng, **`OFFSET`** là số dòng bỏ qua.

- Trang `n`, mỗi trang `size`: `OFFSET = (n - 1) × size`
- Trang 3, size 10: bỏ 20 dòng
- Thông tin trang nằm trong query string, link bookmark được
- OFFSET lớn vẫn đọc qua mọi dòng bị bỏ

### Pageable, Page và Slice
Controller khai báo tham số **`Pageable`**, Spring tự đọc `page`, `size`, `sort`. `Pageable` đếm trang **từ 0**.

| Kiểu | SQL chạy | Dùng khi |
| --- | --- | --- |
| `Page<T>` | lấy trang + `count(*)` | cần thanh số trang |
| `Slice<T>` | lấy `size + 1` dòng | nút "xem thêm" |
| `List<T>` | chỉ lấy trang | tự lo điều hướng |

### Chặn đầu vào từ URL
`size`, `sort` và giá trị lọc đều do người ngoài gửi. Chặn `size` bằng `max-page-size`, lọc cột sort bằng **danh sách trắng**.

```java
Set<String> SORTABLE = Set.of("price", "name", "id");
Sort sort = Sort.by(p.getSort().stream()
    .filter(o -> SORTABLE.contains(o.getProperty()))
    .toList());
```

### Specification ghép WHERE động
**`Specification<T>`** là một mảnh `WHERE`. Mỗi tiêu chí một hàm, trả `null` khi trống; `Specification.allOf` bỏ qua mảnh `null`.

```mermaid
flowchart TD
  F["ProductFilter từ URL"] --> A["factoryIn(f)"]
  F --> B["priceInAnyRange(r)"]
  F --> C["nameContains(q)"]
  A --> M["Specification.allOf"]
  B --> M
  C --> M
  M --> R["findAll(spec, pageable)"]
```

### Dấu ngoặc của khoảng giá
Nhiều khoảng giá phải **OR với nhau trong một Specification**, rồi mới AND với hãng. Ghép sai thứ tự ra mọi sản phẩm trên 20 triệu của mọi hãng.

```sql
where p.factory in (?, ?)
  and (p.price between ? and ? or p.price >= ?)
```

### Ghi nhớ
- URL đếm từ 1: bật `one-indexed-parameters`.
- Khoảng giá là enum, slug lạ thì bỏ.
- `Product_` metamodel: đổi tên field là lỗi compile.
- Join 1-n cần `distinct`, kẻo một sản phẩm lặp.
### Điểm phỏng vấn
- `Page` khác `Slice`? → Page thêm `count(*)`, Slice lấy `size + 1`.
- Vì sao whitelist cột sort? → Cột lạ gây 500 hoặc dò trường nhạy cảm.
- OFFSET sâu chậm thì làm gì? → Chuyển sang keyset pagination.
### Lỗi thường gặp
- `@RequestParam int page` bắt buộc, thiếu `?page=` là lỗi 400.
- Link sang trang khác làm mất các filter đã tick.
- `LIKE '%từ khoá%'` không dùng được index B-tree.
::::

## 1. Vì sao phân trang, và OFFSET/LIMIT làm gì

**Ý chính:** đừng tải cả bảng để hiện 12 sản phẩm; lấy một trang bằng `LIMIT` (số dòng) và `OFFSET` (số dòng bỏ qua).

Trang `n` (đếm từ 1): `OFFSET = (n - 1) × size`. Trang nằm trong query string nên bookmark và Back đều đúng.

:::pitfall[OFFSET lớn vẫn phải đọc qua mọi dòng bị bỏ]{level=mid}
`OFFSET 100000 LIMIT 12` vẫn đọc rồi vứt 100.000 dòng đầu; dòng mới chèn giữa hai lần bấm làm trang sau lặp một dòng. Feed vô hạn hay API xuất dữ liệu: dùng keyset pagination (`WHERE id < :lastId ORDER BY id DESC LIMIT 12`). Trang có số trang thì OFFSET vẫn ổn.
:::

::::deep[SQL phân trang Hibernate sinh và keyset]
- Trang 3 với size 10 bỏ 20 dòng; chia sẻ link cũng đúng trang. Hibernate 6 trên H2 sinh `offset ? rows fetch first ? rows only`, trên MySQL/PostgreSQL là `limit ? offset ?`. Trang 1 bỏ 0 dòng.
- Tải cả bảng tốn RAM, băng thông và thời gian, càng nhiều dữ liệu càng chậm.
- Query string là phần sau dấu `?` của URL, các cặp `khoá=giá trị` nối bằng `&`; nhờ vậy mỗi trang có link riêng.
- `OFFSET 100000` không nhảy thẳng tới dòng 100.001; trang sâu càng chậm. Keyset được đo và giải thích ở [database phần 3](/posts/database-phan-3). Trang sản phẩm vẫn dùng OFFSET được vì ít ai bấm tới trang 500.
::::

## 2. Pageable, Page và Slice trong Spring Data

**Ý chính:** repository kế thừa `JpaRepository` (đã có `PagingAndSortingRepository`); controller khai báo tham số `Pageable` là Spring tự dựng, `findAll` trả `Page<T>`.

```java
@GetMapping({"/", "/products"})
String list(@ModelAttribute("filter") ProductFilter filter,
            @PageableDefault(size = 12, sort = "id") Pageable pageable, Model model) {
    model.addAttribute("page", service.search(filter, safeSort(pageable)));
    return "products/list";
}
```

| Kiểu | SQL chạy | Dùng khi |
| --- | --- | --- |
| `Page<T>` | lấy trang + `select count(*)` | cần thanh số trang 1 2 3 ... |
| `Slice<T>` | một câu lấy `size + 1` dòng | nút "xem thêm", cuộn vô hạn |
| `List<T>` + `Pageable` | chỉ câu lấy trang | tự lo điều hướng |

View dùng `getContent()`, `getNumber()` (từ 0), `getTotalPages()`, `hasNext()`, `hasPrevious()`.

:::pitfall[@RequestParam int page bắt buộc làm trang lỗi 400]{level=junior}
`@RequestParam("page") int page`: thiếu `?page=` là `400 Required parameter 'page' is not present`. `@RequestParam(defaultValue = "1")` vẫn hỏng với `?page=abc` hay `?page=0`. Nhận `Pageable` thì thiếu tham số dùng `@PageableDefault`, giá trị không phải số thì bỏ qua.
:::

::::deep[Cấu hình one-indexed, max-page-size và cách Spring bỏ bớt câu count]
Thêm về bẫy `@RequestParam`: bấm menu dẫn tới `/admin/product` (không có `?page=`) là gặp lỗi 400; `?page=-5` tạo `PageRequest` lỗi. Test `pageParamOptionalOneBasedAndCapped` gửi `page=abc` và vẫn nhận 200. `getContent()` là các dòng; từ `Page` view in nút trước/sau và tô `active` cho trang hiện tại. `Slice` chỉ cần biết còn trang sau.

```properties
spring.data.web.pageable.one-indexed-parameters=true   # URL ?page=1 là trang đầu
spring.data.web.pageable.max-page-size=50              # ?size=100000 bị hạ xuống 50
spring.data.web.pageable.default-page-size=20          # khi không có @PageableDefault
```

`one-indexed-parameters` chỉ đổi **URL**. Bên trong, `Pageable.getPageNumber()` và `Page.getNumber()` vẫn đếm từ 0, nên view phải `+1` khi in số trang (`${i == page.number + 1}`). Test trong lab: không truyền gì → `number = 0`, `size = 12`; `?page=2` → `number = 1`; `?size=100000` → `size = 50`.

Không chặn `size` thì `?size=1000000` là một lệnh tải cả bảng, ai cũng gửi được.

Spring Data không phải lúc nào cũng chạy câu count. Khi trang đầu đã có ít dòng hơn `size`, nó biết tổng ngay mà không cần đếm (`PageableExecutionUtils`). Bật `spring.jpa.show-sql=true` khi chạy các test lọc của lab: 10 câu lấy trang nhưng chỉ 4 câu `select count(p1_0.id) from product p1_0`, vì các lần lọc còn lại ra ít hơn 12 dòng.

Lỗi giao diện khi bảng rỗng: vòng lặp in số trang từ 1 tới `totalPages`, mà `totalPages = 0` thì JSP ném `'end' < 0`. Trong Thymeleaf, `#numbers.sequence(1, 0)` không lỗi mà đếm **lùi** ra 1, 0. Bọc thanh phân trang trong `th:if="${page.totalPages > 1}"` và in "Không có dữ liệu" khi `page.empty`.
::::

## 3. Sort an toàn và link giữ nguyên filter

**Ý chính:** `?sort=price,desc` cho người dùng chọn cột `ORDER BY`, nên lọc cột bằng danh sách trắng trước khi xuống repository.

```java
private static final Set<String> SORTABLE = Set.of("price", "name", "id");

static Pageable safeSort(Pageable p) {
    Sort sort = Sort.by(p.getSort().stream().filter(o -> SORTABLE.contains(o.getProperty())).toList());
    return PageRequest.of(p.getPageNumber(), p.getPageSize(), sort.isUnsorted() ? Sort.by("id") : sort);
}
```

Cột lạ (`?sort=passwordHash`) hoặc ném `PropertyReferenceException` thành 500, hoặc cho người ngoài dò trường nhạy cảm. Luôn có `id` cuối để thứ tự giữa các trang ổn định.

Link sang trang khác phải **giữ nguyên filter**; đổi filter thì về trang 1. Thymeleaf: `@{/products(page=${i}, factory=${filter.factory}, price=${filter.price}, sort=${param.sort})}`.

::::deep[Sort không phải SQL injection cổ điển, và percent-encoding]
- Spring Data đổi `sort` thành `Sort` và không nối chuỗi vào SQL thô, nên đây không phải SQL injection cổ điển. Danh sách trắng chặn cả lỗi 500 lẫn việc dò dữ liệu.
- Link chỉ có `?page=3` là người dùng mất các ô đã tick. Biểu thức Thymeleaf trên dựng lại query string; giá trị null bị bỏ.
- URL có `%2C` thay cho dấu phẩy là bình thường: trình duyệt mã hoá ký tự đặc biệt (percent-encoding), Spring giải mã trước khi bind.
::::

## 4. Các cách viết truy vấn lọc

**Ý chính:** query method và JPQL hợp với điều kiện cố định; số điều kiện đổi theo ô người dùng tick thì cần dựng `WHERE` lúc chạy.

| Cách | Hợp khi |
| --- | --- |
| Query method, `@Query` JPQL | Điều kiện cố định |
| Criteria API | Dựng động hoàn toàn, nhưng dài |
| **Specification** | Lọc động trên một entity |
| QueryDSL | Nhiều query động, type-safe |

::::deep[Bảng đầy đủ và Specification trong bài JPA trước]
| Cách | Ví dụ | Hợp khi | Vướng ở đâu |
| --- | --- | --- | --- |
| Query method | `findByFactoryInAndPriceBetween` | 1-2 điều kiện cố định | 3 tiêu chí tuỳ chọn là 2³ = 8 method |
| `@Query` JPQL | `where (:f is null or p.factory in :f)` | điều kiện cố định, cần join | mẹo `is null or` làm plan kém, khó đọc |
| Criteria API | `cb.and(...)` với `EntityManager` | dựng động hoàn toàn | dài, lặp code |
| **Specification** | `allOf(factoryIn(f), priceAtLeast(min))` | lọc động trên một entity | join phức tạp và projection thì vụng |
| QueryDSL | `product.factory.in(f).and(...)` | nhiều query động, type-safe | thêm thư viện và bước sinh code |

Specification là Criteria gói gọn thành từng mảnh. `orm-va-jpa-phan-2` đã có ví dụ Specification ngắn và so JPQL với native query ([JPA phần 2](/posts/orm-va-jpa-phan-2)).
::::

## 5. Specification và JPA metamodel

**Ý chính:** `Specification<T>` là hàm `(root, query, cb) -> Predicate`; repository kế thừa thêm `JpaSpecificationExecutor<T>` để có `findAll(spec, pageable)`.

`Predicate` ở đây là `jakarta.persistence.criteria.Predicate` (biểu thức `WHERE` chạy trong DB), không phải `java.util.function.Predicate`.

```java
public static Specification<Product> factoryIn(Collection<String> factories) {
    if (factories == null || factories.isEmpty()) return null;      // không lọc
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

`Product_` là **metamodel** sinh lúc compile: đổi tên field `price` thì code lọc lỗi compile, thay vì `root.get("price")` lỗi lúc chạy.

:::pitfall[Khai báo hibernate-jpamodelgen như một dependency có version cứng]{level=mid}
Đừng thêm `hibernate-jpamodelgen:6.4.1.Final` vào `<dependencies>`: version cứng lệch với Hibernate của Spring Boot, và có IDE không chạy processor nên không thấy `Product_`. Khai báo trong `annotationProcessorPaths` với `${hibernate.version}`.
:::

::::deep[pom.xml cho metamodel và nhóm Specification đầy đủ của lab]
- `root` là entity đang truy vấn, `cb` (CriteriaBuilder) tạo điều kiện, `query` dùng khi cần sửa cả câu (distinct, group by).
- `java.util.function.Predicate` là hàm trả `boolean` chạy trong Java; cùng tên, khác hoàn toàn.
- `Product_` do annotation processor sinh, có field type-safe cho từng thuộc tính (`Product_.price` là `SingularAttribute<Product, BigDecimal>`).
- Bản cơ bản khai báo jpamodelgen với `scope provided`. `annotationProcessorPaths` nằm trong `maven-compiler-plugin`, `${hibernate.version}` do Boot parent cung cấp. Từ Hibernate 6.3, artifact mới tên `hibernate-processor`; `hibernate-jpamodelgen` vẫn được phát hành để tương thích.

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-compiler-plugin</artifactId>
  <configuration>
    <annotationProcessorPaths>
      <path>
        <groupId>org.hibernate.orm</groupId>
        <artifactId>hibernate-jpamodelgen</artifactId>
        <version>${hibernate.version}</version>   <!-- 6.6.x theo Spring Boot 3.5 -->
      </path>
    </annotationProcessorPaths>
  </configuration>
</plugin>
```

Class sinh ra nằm ở `target/generated-sources/annotations/.../Product_.java`.

```java
public final class ProductSpecs {
    public static Specification<Product> nameContains(String q) {
        if (q == null || q.isBlank()) return null;
        String pattern = "%" + q.trim().toLowerCase() + "%";
        return (root, query, cb) -> cb.like(cb.lower(root.get(Product_.name)), pattern);
    }
    public static Specification<Product> targetIn(Collection<String> targets) { /* như factoryIn */ }
    public static Specification<Product> priceAtMost(BigDecimal max) { /* lessThanOrEqualTo */ }

    /** (r1 OR r2 OR ...), rồi AND với các tiêu chí khác. */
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

`Specification.allOf` (Spring Data 3.x) bỏ qua phần tử `null`, nên mỗi hàm trả `null` khi tham số trống là đủ, không cần `if` ở service. Cách cũ `Specification.where(a).and(b)` cũng chấp nhận null.
::::

## 6. Lab: lọc sản phẩm theo hãng, mục đích và khoảng giá

**Ý chính:** gom query string vào record `ProductFilter`, đổi slug khoảng giá thành enum, mỗi tiêu chí một Specification, ghép bằng `allOf`; các khoảng giá OR trong **một** Specification nên dấu ngoặc luôn đúng.

Đề bài: trang `/products` hỗ trợ

1. `minPrice`, `maxPrice`: giá tối thiểu, tối đa.
2. `factory=APPLE` hoặc `factory=APPLE,DELL`: một hoặc nhiều hãng (điều kiện `IN`).
3. `target=GAMING,VAN-PHONG`: mục đích sử dụng, nhiều giá trị.
4. `price=10-15-trieu,tren-20-trieu`: một hoặc nhiều khoảng giá cố định.
5. `q=tuf`: tìm theo tên; kết hợp tất cả cùng `page` và `sort`.

```java
/** Spring tự tách "APPLE,DELL" thành List<String> khi bind. */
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

SQL Hibernate sinh cho `?price=10-15-trieu,tren-20-trieu&factory=APPLE,ASUS`:

```sql
select ... from product p1_0
where p1_0.factory in (?,?) and (p1_0.price between ? and ? or p1_0.price>=?)
order by p1_0.id offset ? rows fetch first ? rows only
```

Dấu ngoặc quanh hai khoảng giá là điều quan trọng nhất. Mỗi khoảng một Specification rồi nối `.or()` vào chuỗi `.and()` dễ ra `factory IN (...) AND r1 OR r2`: mọi sản phẩm trên 20 triệu của **mọi** hãng.

Test `filterByFactoryListAndPriceRanges` (đều qua):

| Query | Kết quả |
| --- | --- |
| `factory=APPLE,DELL` | MacBook và Dell |
| Hai khoảng giá | MacBook (25 triệu) và Dell (12 triệu) |
| Thêm `factory=APPLE,ASUS` | Chỉ MacBook |
| `minPrice=16000000&sort=price,desc` | MacBook rồi Asus |
| Slug lạ `khong-ton-tai` | Bị bỏ, chỉ còn lọc `q=tuf` |

:::pitfall[Parse khoảng giá từ chuỗi URL bằng split và parseInt]{level=mid}
Slug kiểu `10-toi-15-trieu`, `16-toi-20trieu` cắt chuỗi lấy số thì lỗi parse khi slug lệch, hở khoảng 15–16 triệu, và ai cũng gửi được `1-toi-999999999999-trieu`. Coi slug là **khoá** tra trong enum: slug lạ thì bỏ.
:::

:::pitfall[LIKE '%từ khoá%' không dùng được index B-tree]{level=mid}
`lower(name) like '%tuf%'` có wildcard ở đầu nên phải quét cả bảng. Vài triệu dòng thì cần full-text index, trigram (`pg_trgm` với GIN) hoặc Elasticsearch. Lab chưa escape `%` và `_`, nên `q=%` khớp mọi dòng.
:::

::::deep[Count query, fetch join và DISTINCT khi Specification có join]
Thêm về hai bẫy trên:

- SQL lấy từ log khi chạy test. Thứ tự nối `.or()`/`.and()` quyết định kết quả.
- Slug là khoá thì khoảng giá do server định nghĩa: URL vẫn đẹp cho SEO, còn dữ liệu đầu vào là tập hữu hạn. Slug không đều là kiểu thiếu dấu gạch.
- LIKE: DB không dùng được index B-tree trên `name`; vài nghìn sản phẩm thì không sao. Xem [bài indexing](/posts/elasticsearch-indexing-co-ban). Escape `%` và `_`, hoặc dùng `cb.like(expr, pattern, '\\')` với pattern đã escape.

Khi lọc theo một bảng con (ví dụ sản phẩm có ít nhất một đánh giá 5 sao), Specification phải join:

```java
static Specification<Product> hasRatingAtLeast(int stars) {
    return (root, query, cb) -> {
        query.distinct(true);                        // join 1-n làm một sản phẩm lặp nhiều dòng
        Join<Product, Review> r = root.join(Product_.reviews);
        return cb.greaterThanOrEqualTo(r.get(Review_.stars), stars);
    };
}
```

(Đoạn này **chưa chạy**: lab không có entity `Review`.)

Ba điểm cần biết:

- **Join 1-n nhân dòng**: không có `distinct`, một sản phẩm có 3 review khớp hiện 3 lần trên trang và tổng số dòng sai.
- **Fetch join trong Specification + phân trang**: `root.fetch(...)` làm Hibernate phân trang trong RAM (cảnh báo HHH90003004, như ở [phần 2](/posts/gio-hang-va-dat-hang-spring)). Câu count do Spring Data sinh từ cùng Specification sẽ lỗi vì count không có fetch. Nếu buộc phải fetch, kiểm `query.getResultType()`: chỉ fetch khi không phải `Long` (câu count).
- **Projection cho trang danh sách**: entity `Product` của lab có cột `@Lob detailDesc`, và câu lấy trang chọn cả nó. Trang danh sách chỉ cần tên, giá, ảnh; dùng interface projection hoặc DTO (Spring Data 3.x có `findBy(spec, q -> q.as(ProductCard.class).page(pageable))`, chưa chạy trong lab) để không kéo text dài qua mạng.
::::

## Ghi nhớ

- [ ] Nhận `Pageable` thay cho `@RequestParam int page`; bên trong page đếm từ 0.
- [ ] `Page` khi cần tổng số trang, `Slice` cho "xem thêm", keyset cho trang sâu.
- [ ] Mỗi tiêu chí một Specification trả `null` khi trống, ghép bằng `allOf`.
- [ ] Khoảng giá OR trong một Specification để dấu ngoặc đúng.
- [ ] Chặn ba đầu vào từ URL: `size`, `sort`, giá trị lọc.
- [ ] Cẩn thận LIKE có `%` ở đầu và fetch join khi phân trang.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| pagination | /ˌpædʒ.əˈneɪ.ʃən/ | phân trang | "Pagination keeps each response small and predictable." |
| offset | /ˈɔːf.set/ | số dòng bỏ qua | "Deep offsets get slower because the database still scans the skipped rows." |
| keyset pagination | /ˈkiː.set ˌpædʒ.əˈneɪ.ʃən/ | phân trang theo khoá cuối | "For infinite scroll I'd switch to keyset pagination." |
| query string | /ˈkwɪr.i strɪŋ/ | phần tham số sau dấu ? | "Filters live in the query string, so every page is bookmarkable." |
| count query | /kaʊnt ˈkwɪr.i/ | câu đếm tổng số dòng | "Page runs an extra count query; Slice doesn't." |
| specification | /ˌspes.ə.fəˈkeɪ.ʃən/ | mảnh điều kiện truy vấn | "Each filter is a small specification, combined with allOf." |
| predicate | /ˈpred.ɪ.kət/ | biểu thức điều kiện | "The criteria builder returns a predicate for the WHERE clause." |
| metamodel | /ˈmet.əˌmɑː.dəl/ | class mô tả thuộc tính entity | "The generated metamodel makes attribute names type-safe." |
| allowlist | /ˈaʊ.loʊ.lɪst/ | danh sách trắng | "Sort fields go through an allowlist before reaching the repository." |
| leading wildcard | /ˈliː.dɪŋ ˈwaɪld.kerd/ | ký tự % ở đầu mẫu LIKE | "A leading wildcard rules out a B-tree index." |
