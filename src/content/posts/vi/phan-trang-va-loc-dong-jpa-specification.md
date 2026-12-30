---
title: "Phân trang và lọc động trong Spring: Pageable, Page, Slice và JPA Specification"
description: "Trang sản phẩm tải cả bảng để hiện 12 món, và bộ lọc ba tiêu chí thì phải viết tám method. Cách để Spring đọc page và size, ghép điều kiện lọc bằng Specification, đặt đúng dấu ngoặc cho khoảng giá, và chọn giữa Page, Slice với keyset."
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
Cho controller nhận `Pageable`, chặn `size` tối đa, và chỉ cho sắp xếp theo những cột bạn liệt kê sẵn. Mỗi tiêu chí lọc viết thành một `Specification` rồi ghép bằng `allOf`; nhiều khoảng giá phải OR với nhau trong cùng một mảnh. Cần số trang thì dùng `Page`, chỉ cần nút xem thêm thì `Slice`, còn trang rất sâu hay job xuất dữ liệu thì lọc theo khoá cuối.
:::

::::sheet
### Phân trang bằng OFFSET và LIMIT
Lấy cả bảng để hiện 12 sản phẩm là phí RAM và băng thông. Phân trang chỉ lấy một trang: **`LIMIT`** là số dòng lấy, **`OFFSET`** là số dòng bỏ qua.

- Trang `n`, mỗi trang `size` dòng: `OFFSET = (n - 1) × size`
- Trang 3, size 10: bỏ qua 20 dòng
- Số trang nằm trong query string nên bookmark được
- OFFSET lớn vẫn đọc mọi dòng bị bỏ qua

### Pageable, Page và Slice
Controller khai báo tham số `Pageable` thì Spring tự đọc `page`, `size`, `sort` từ URL. `Pageable` đếm trang từ 0.

| Kiểu | SQL chạy | Dùng khi |
| --- | --- | --- |
| `Page<T>` | lấy trang + `count(*)` | cần thanh số trang |
| `Slice<T>` | lấy `size + 1` dòng | có nút "xem thêm" |
| `List<T>` | chỉ lấy trang | tự làm chuyển trang |

### Giới hạn size và cột sort lấy từ URL
`size`, `sort` và giá trị lọc đều do người ngoài gửi. Giới hạn `size` bằng `max-page-size`, chỉ nhận cột sort trong **danh sách trắng**.

```java
Set<String> SORTABLE = Set.of("price", "name", "id");
Sort sort = Sort.by(p.getSort().stream()
    .filter(o -> SORTABLE.contains(o.getProperty()))
    .toList());
```

### Ghép điều kiện WHERE động bằng Specification
Mỗi **`Specification<T>`** là một điều kiện trong `WHERE`. Tiêu chí trống thì trả `Specification.unrestricted()`, vì từ Spring Data JPA 4 `allOf` gặp `null` sẽ ném lỗi.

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

### Đặt ngoặc khi lọc nhiều khoảng giá
Các khoảng giá phải OR với nhau trong một Specification, rồi mới AND với hãng. Ghép sai thì ra mọi sản phẩm trên 20 triệu của mọi hãng.

```sql
where p.factory in (?, ?)
  and (p.price between ? and ? or p.price >= ?)
```

### Ghi nhớ
- Muốn URL đếm trang từ 1 thì bật `one-indexed-parameters`.
- Khoảng giá là enum, slug lạ thì bỏ qua.
- Có metamodel `Product_`, đổi tên field sẽ báo lỗi compile.
- Join 1-n cần `distinct` để sản phẩm không bị lặp.
### Điểm phỏng vấn
- `Page` khác `Slice` thế nào? → Page chạy thêm `count(*)`, Slice lấy `size + 1` dòng.
- Vì sao cần danh sách trắng cho cột sort? → Cột lạ gây lỗi 500 hoặc làm lộ trường nhạy cảm.
- OFFSET lớn bị chậm thì sao? → Chuyển sang keyset pagination.
### Lỗi thường gặp
- Khai `@RequestParam int page` bắt buộc nên thiếu `?page=` là lỗi 400.
- Link sang trang khác làm mất các filter đã tick.
- `LIKE '%từ khoá%'` không dùng được index B-tree.
::::

Trang `/products` tải cả bảng lên chỉ để hiện 12 sản phẩm. Người sửa đầu tiên thêm `@RequestParam int page`, thế là link cũ không có `?page=` trả 400. Người thứ hai làm bộ lọc bằng query method và phải viết tám method cho tám tổ hợp. Rồi có người gõ `?sort=passwordHash` và nhận lỗi 500.

## Dùng Pageable để đọc page, size và sort từ URL

**Khai một tham số `Pageable` trong controller, Spring tự đọc URL. Bạn chỉ cần giới hạn `size` và lọc tên cột sort.**

Thiếu `page` thì lấy trang đầu, thiếu `size` thì lấy 20. Repository nhận `Pageable` và sinh ra `LIMIT` với `OFFSET`.

| Cần chỉnh | Cách làm |
| --- | --- |
| Trang đếm từ 0 | Bật `spring.data.web.pageable.one-indexed-parameters=true`. `Page.getNumber()` vẫn đếm từ 0, view tự cộng 1 |
| `max-page-size` mặc định 2000 | Đặt 50 thì `?size=100000` cũng chỉ lấy 50 dòng |
| `sort` do người ngoài gõ vào | Chỉ nhận tên cột trong danh sách cho phép |

Nối thêm `id` vào cuối `sort`. Nếu không, các sản phẩm cùng giá có thể đổi thứ tự giữa hai lần gọi, khách thấy một món ở cả trang 1 lẫn trang 2.

## Ghép điều kiện lọc động bằng JPA Specification

**Mỗi `Specification<T>` là một mảnh của câu `WHERE`. Viết mỗi tiêu chí một hàm, rồi ghép lại lúc chạy.**

Repository kế thừa thêm `JpaSpecificationExecutor<Product>` để có `findAll(spec, pageable)`.

```java
public static Specification<Product> factoryIn(Collection<String> factories) {
    if (factories == null || factories.isEmpty()) return Specification.unrestricted();  // không lọc
    return (root, query, cb) -> root.get(Product_.factory).in(factories);
}
public static Specification<Product> priceInAnyRange(List<PriceRange> ranges) {  // OR trong MỘT spec
    if (ranges == null || ranges.isEmpty()) return Specification.unrestricted();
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

- Tiêu chí trống thì trả `Specification.unrestricted()`. Trả `null` thì từ Spring Data JPA 4 (đi cùng Spring Boot 4), `allOf` ném `IllegalArgumentException: Other specification must not be null`.
- `Product_` do `hibernate-processor` sinh lúc compile, đổi tên field là báo lỗi ngay. Viết `root.get("price")` thì tới lúc có người bấm lọc mới lỗi.
- Khoảng giá trên URL là một chữ như `10-15-trieu`, tra trong enum `PriceRange`, không có thì bỏ qua.

## OR nhiều khoảng giá trong một Specification

**Các khoảng giá phải OR với nhau trước, rồi mới AND với hãng, nên gom chúng vào một Specification.**

`priceInAnyRange` ở trên tạo cặp ngoặc bao quanh các khoảng giá. Nối bằng `.and().or()` thì mất cặp ngoặc đó và lọc sai, bài tập 1 có ví dụ.

- Điều kiện phải join bảng con: thêm `query.distinct(true)`, nếu không sản phẩm có ba tag khớp sẽ hiện ba lần.
- Đừng fetch join bảng con trong câu có phân trang. Hibernate tải hết về rồi cắt trang trong RAM, chỉ để lại cảnh báo `HHH90003004` trong log.
- Link sang trang 2 phải mang theo mọi filter đang tick. Đổi filter thì quay về trang 1.

## So sánh Page, Slice và keyset pagination

**Cần thanh số trang thì dùng `Page`, chỉ có nút "xem thêm" thì dùng `Slice`, đi sâu thì dùng keyset.**

| Cách | Chi phí | Hợp với |
| --- | --- | --- |
| `Page` | Thêm một câu `count(*)`, có khi rất lâu khi bảng vài triệu dòng và bộ lọc phức tạp | Bảng vài chục nghìn dòng |
| `Slice` | Lấy dư một dòng để biết còn nữa không, không đếm | Nút "xem thêm" |
| Keyset: `WHERE id < :lastId ORDER BY id DESC LIMIT 12` | Sâu cỡ nào cũng nhanh như trang đầu, nhưng không nhảy thẳng tới trang 37 được | Job xuất dữ liệu |

`Page` và `Slice` vẫn dùng `OFFSET`, tức database đọc rồi bỏ đi mọi dòng phía trước. [Bài về thiết kế REST API](https://steelreed.com/posts/thiet-ke-rest-api-nang-cao/) đi kỹ hơn phần này.

## Bài tập

### Bài 1: Sửa bộ lọc Specification nối sai AND và OR

AI ghép bộ lọc thế này: `Specification.where(factoryIn(f)).and(range1).or(range2)`, ghi chú "lọc hãng và hai khoảng giá". Với `factory=APPLE`, khoảng 10 tới 15 triệu và khoảng trên 20 triệu, kết quả có cả laptop Dell 25 triệu. Vì sao? Viết test bắt được lỗi này rồi sửa.

::::deep[Lời giải Bài 1]
Chuỗi đó sinh ra `factory IN ('APPLE') AND r1 OR r2`. AND được tính trước OR, nên mọi sản phẩm trên 20 triệu của hãng nào cũng khớp.

Test cần một MacBook 25 triệu và một Dell 25 triệu. Lọc `factory=APPLE&price=10-15-trieu,tren-20-trieu`, mong chỉ thấy MacBook. Dữ liệu test mà toàn Apple thì không bao giờ lộ lỗi.

Sửa bằng cách gom các khoảng giá vào một Specification với `cb.or(...)`, rồi `allOf(factoryIn(f), priceInAnyRange(ranges))`. Mở log SQL xem đã có ngoặc quanh hai khoảng chưa.
::::

### Bài 2: Chọn Page, Slice hay keyset cho ba trường hợp

Ba chỗ cần phân trang: (a) trang quản trị 2 triệu đơn, admin muốn thấy "trang 3/1.240"; (b) app mobile cuộn danh sách sản phẩm; (c) job mỗi đêm xuất toàn bộ đơn ra CSV. Chọn cách làm cho từng chỗ.

::::deep[Lời giải Bài 2]
(a) `Page`, nhưng đừng đếm 2 triệu dòng ở mỗi lần bấm. Giữ tổng số trong cache vài phút, hoặc hỏi lại admin xem "hơn 10.000 kết quả" đã đủ chưa. Thường là đủ.

(b) `Slice` hoặc keyset. Keyset có thêm cái lợi là sản phẩm mới chèn vào đầu danh sách không làm khách thấy lặp món cũ.

(c) Keyset theo `id`. `OFFSET` càng về sau càng chậm, và nếu có đơn bị xoá giữa hai lô thì job bỏ sót dòng.
::::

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
