---
title: "Phân trang và lọc động trong Spring: Pageable, Page, Slice và JPA Specification"
description: "Phân trang với Pageable và @PageableDefault, Page so với Slice, page bắt đầu từ 0 hay 1, chặn size và sort lạ; lọc sản phẩm theo hãng, mục đích, khoảng giá bằng Specification và JPA metamodel; gộp OR đúng cách, giữ filter trên URL, và các bẫy LIKE, count query, fetch join. Kèm lab Spring Boot 3 chạy bằng test."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-data-jpa, pagination, specification, criteria-api, spring-mvc]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: [1. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · [2. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · **3. Phân trang và lọc động**

:::summary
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

- Controller nhận `Pageable` (`page` đếm **từ 0**, `size`, `sort`); repository trả `Page<T>`. Chặn `size` bằng `max-page-size`.
- `Page` chạy thêm `count(*)`; `Slice` chỉ lấy `size + 1` dòng, rẻ hơn cho nút "xem thêm".
- `Specification<T>` là một mảnh `WHERE`; ghép bằng `Specification.allOf(...)`, mảnh `null` bị bỏ qua.
- Nhiều khoảng giá phải **OR với nhau** trước, rồi mới AND: `(r1 OR r2) AND factory IN (...)`.
- Bẫy số 1: `sort` và giá trị lọc đi thẳng từ URL. Chỉ nhận cột trong danh sách trắng và khoảng giá có trong enum.

**Đọc tiếp nếu:** trang danh sách của bạn có bộ lọc tick nhiều ô và thanh số trang.
:::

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

## 1. Vấn đề

Trang `/products` tải cả bảng để hiện 12 sản phẩm. Bản sửa dùng `@RequestParam int page`: thiếu `?page=` là lỗi 400. Bộ lọc viết bằng query method thì 3 tiêu chí tuỳ chọn thành 2³ = 8 method, và `?sort=passwordHash` trả lỗi 500.

## 2. Ý chính

Như cuốn danh bạ: **`Pageable`** là số trang và số dòng mỗi trang; **`Specification`** là những tấm lọc trong suốt chồng lên nhau, tấm nào không dùng thì rút ra.

Phân trang lấy một trang bằng `LIMIT` (số dòng) và `OFFSET` (số dòng bỏ qua). Trang nằm trong query string nên bookmark và nút Back đều đúng. `OFFSET 100000` vẫn đọc rồi vứt 100.000 dòng: feed vô hạn hay API xuất dữ liệu dùng **keyset** (`WHERE id < :lastId ORDER BY id DESC LIMIT 12`).

| Kiểu trả về | SQL chạy | Dùng khi | Không dùng khi |
| --- | --- | --- | --- |
| `Page<T>` | trang + `select count(*)` | thanh số trang 1 2 3 | bảng lớn, count đắt |
| `Slice<T>` | một câu lấy `size + 1` dòng | nút "xem thêm", cuộn vô hạn | cần tổng số trang |
| Keyset | `WHERE id < :last` | trang sâu, xuất dữ liệu | nhảy thẳng tới trang 37 |

### 2.1 Lọc động viết bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Query method, `@Query` JPQL | điều kiện cố định | tiêu chí tuỳ chọn: bùng số method |
| **Specification** | lọc động trên một entity | join phức tạp, projection |
| QueryDSL | nhiều query động, type-safe | không muốn thêm thư viện, bước sinh code |

`Specification<T>` là hàm `(root, query, cb) -> Predicate` (`jakarta.persistence.criteria.Predicate`, chạy trong DB). Repository kế thừa thêm `JpaSpecificationExecutor<T>` để có `findAll(spec, pageable)`. **Metamodel** `Product_` sinh lúc compile: đổi tên field thì lỗi compile, không lỗi lúc chạy như `root.get("price")`.

## 3. Trong Java

```java
public static Specification<Product> factoryIn(Collection<String> factories) {
    if (factories == null || factories.isEmpty()) return null;      // null = không lọc
    return (root, query, cb) -> root.get(Product_.factory).in(factories);
}
public static Specification<Product> priceInAnyRange(List<PriceRange> ranges) {  // OR trong MỘT spec
    if (ranges == null || ranges.isEmpty()) return null;
    return (root, query, cb) -> cb.or(ranges.stream()
            .map(r -> r.max() == null ? cb.greaterThanOrEqualTo(root.get(Product_.price), r.min())
                                      : cb.between(root.get(Product_.price), r.min(), r.max()))
            .toArray(Predicate[]::new));
}

private static final Set<String> SORTABLE = Set.of("price", "name", "id");
static Pageable safeSort(Pageable p) {
    Sort sort = Sort.by(p.getSort().stream().filter(o -> SORTABLE.contains(o.getProperty())).toList());
    return PageRequest.of(p.getPageNumber(), p.getPageSize(), sort.and(Sort.by("id")));  // id cuối: thứ tự ổn định
}
// Specification.allOf(nameContains(f.q()), factoryIn(f.factory()), priceInAnyRange(f.priceRanges()))
// SQL: where p.factory in (?,?) and (p.price between ? and ? or p.price >= ?)
```

Khoảng giá nhận từ URL dạng slug (`10-15-trieu`) và tra trong enum `PriceRange`; slug lạ thì bỏ, không `split` rồi `parseInt`.

::::deep[Cấu hình Pageable, link giữ filter và join trong Specification]
- `spring.data.web.pageable.one-indexed-parameters=true` cho `?page=1` là trang đầu, nhưng `Page.getNumber()` vẫn đếm từ 0: view phải `+1`. `max-page-size=50` hạ `?size=100000` xuống 50.
- Link sang trang khác phải **giữ nguyên filter**; đổi filter thì về trang 1. Thymeleaf: `@{/products(page=${i}, factory=${filter.factory}, sort=${param.sort})}`.
- Bảng rỗng: `totalPages = 0`; `#numbers.sequence(1, 0)` đếm **lùi** ra 1, 0. Bọc thanh phân trang trong `th:if="${page.totalPages > 0}"`.
- **Join 1-n** trong Specification nhân dòng: thêm `query.distinct(true)`. **Fetch join** kèm phân trang làm Hibernate phân trang trong RAM (cảnh báo HHH90003004).
- **`LIKE '%tuf%'`** không dùng được index B-tree; vài triệu dòng thì cần full-text, `pg_trgm` hoặc Elasticsearch. Escape `%` và `_` trong từ khoá.
- `hibernate-jpamodelgen` khai trong `annotationProcessorPaths` với `${hibernate.version}`, không version cứng.
::::

## 4. Làm việc với AI

**Giao cho AI:** từng hàm Specification, record filter, test cho mọi tổ hợp lọc.

**Tự kiểm:**

- [ ] Nhận `Pageable`, không `@RequestParam int page`; có `max-page-size`.
- [ ] Cột sort qua danh sách trắng, luôn có `id` cuối.
- [ ] Nhiều khoảng giá OR trong một Specification, có ngoặc đúng trong SQL log.
- [ ] Giá trị lọc tra trong enum hoặc tập hữu hạn, không parse tự do.
- [ ] Join 1-n có `distinct`; không fetch join kèm phân trang.

## 5. Bài tập

### Bài 1: Duyệt bộ lọc khoảng giá AI viết

AI ghép: `Specification.where(factoryIn(f)).and(range1).or(range2)`, mô tả "lọc hãng và hai khoảng giá". Với `factory=APPLE` và hai khoảng 10–15 triệu, trên 20 triệu, kết quả có cả laptop Dell 25 triệu. Vì sao? Nêu test và sửa.

::::deep[Lời giải Bài 1]
- Chuỗi `.and().or()` sinh `factory IN ('APPLE') AND r1 OR r2`: AND ưu tiên hơn OR, nên mọi sản phẩm trên 20 triệu của **mọi** hãng đều khớp.
- Test: dữ liệu có MacBook 25 triệu, Dell 25 triệu; lọc `factory=APPLE&price=10-15-trieu,tren-20-trieu`; kỳ vọng chỉ MacBook.
- Sửa: gom các khoảng vào **một** Specification bằng `cb.or(...)`, rồi `allOf(factoryIn(f), priceInAnyRange(ranges))`; kiểm SQL log có ngoặc quanh hai khoảng.
::::

### Bài 2: Chọn Page hay Slice

(a) Trang quản trị đơn hàng, 2 triệu dòng, admin cần biết "trang 3/1.240". (b) App mobile cuộn feed sản phẩm. (c) Job xuất toàn bộ đơn ra CSV mỗi đêm. Chọn cách phân trang cho mỗi trường hợp.

::::deep[Lời giải Bài 2]
- **(a) `Page`**, nhưng count 2 triệu dòng mỗi lần đắt: cache tổng số vài phút, hoặc hiển thị "hơn 10.000 kết quả" khi vượt ngưỡng.
- **(b) `Slice`** hoặc keyset: không cần tổng, chỉ cần "còn nữa không"; keyset không lặp dòng khi có sản phẩm mới chèn vào.
- **(c) Keyset** theo `id`: `OFFSET` sâu chậm dần và lặp hoặc bỏ sót dòng khi dữ liệu thay đổi giữa hai lô.
::::

## Tóm tắt

- `Pageable` vào, `Page` hoặc `Slice` ra; chặn `size`.
- `Page` thêm `count(*)`; `Slice` lấy `size + 1`; trang sâu dùng keyset.
- Mỗi tiêu chí một Specification trả `null` khi trống, ghép bằng `allOf`.
- Các khoảng giá OR trong một Specification rồi mới AND.
- Cột sort và giá trị lọc qua danh sách trắng.

Đọc thêm: [ORM và JPA phần 2](/posts/orm-va-jpa-phan-2).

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
