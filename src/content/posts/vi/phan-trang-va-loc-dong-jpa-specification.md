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
**`Specification<T>`** là một mảnh `WHERE`. Mỗi tiêu chí một hàm, trống thì trả `Specification.unrestricted()`. Từ Spring Data JPA 4, `allOf` gặp `null` là ném lỗi.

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

Trang `/products` tải cả bảng lên chỉ để hiện 12 sản phẩm. Người sửa đầu tiên thêm `@RequestParam int page`, và từ hôm đó link cũ không có `?page=` trả 400. Người thứ hai làm bộ lọc theo tên, hãng, khoảng giá bằng query method của Spring Data. Tiêu chí nào cũng có thể bỏ trống nên phải viết đủ tám method cho tám tổ hợp. Rồi có người gõ `?sort=passwordHash` lên thanh địa chỉ và nhận lỗi 500.

Cả ba việc này Spring đều đã có sẵn đồ để làm.

## Để Spring đọc page, size và sort

Khai một tham số kiểu `Pageable` trong controller là xong. Thiếu `page` thì nó lấy trang đầu, thiếu `size` thì lấy 20. Repository nhận nguyên `Pageable` đó và sinh ra `LIMIT` với `OFFSET`.

Có hai con số nên chỉnh. `Pageable` đếm trang từ 0. Muốn khách thấy `?page=1` là trang đầu thì bật `spring.data.web.pageable.one-indexed-parameters=true`, và nhớ `Page.getNumber()` trả về vẫn đếm từ 0, view phải tự cộng 1. Số kia là `max-page-size`: mặc định 2000, quá rộng cho một trang danh sách. Đặt 50 thì `?size=100000` cũng chỉ lấy 50 dòng.

`sort` là chữ do người ngoài gõ vào nên phải lọc. Giữ một tập tên cột được phép, tên lạ thì bỏ qua. Nối thêm `id` vào cuối, vì mười sản phẩm cùng giá mà không có gì phân định thì thứ tự giữa hai lần gọi có thể khác nhau, khách thấy một món ở cả trang 1 lẫn trang 2.

## Ba tiêu chí, ba mảnh WHERE

`Specification<T>` là một mảnh của câu `WHERE`, viết bằng Java. Ba tiêu chí thì viết ba hàm, rồi ghép lại lúc chạy. Repository chỉ cần kế thừa thêm `JpaSpecificationExecutor<Product>` để có `findAll(spec, pageable)`.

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

Nhiều bài viết cũ, và cả AI, trả `null` khi tiêu chí trống. Với Spring Data JPA 4 (đi cùng Spring Boot 4) thì `allOf` ném `IllegalArgumentException: Other specification must not be null`. Trả `Specification.unrestricted()`, nghĩa là mảnh này không thêm điều kiện gì.

`Product_` là class sinh ra lúc compile bởi `hibernate-processor`. Dùng nó thì đổi tên field là code đỏ ngay, còn viết `root.get("price")` thì phải chờ tới lúc có người bấm lọc.

Khoảng giá trên URL nên là một chữ như `10-15-trieu`, tra trong enum `PriceRange`, không có thì bỏ. Tự cắt chuỗi rồi `parseInt` là mở thêm một chỗ cho người ta thử nghịch.

## Hai khoảng giá cần một cặp ngoặc

Khách tick hãng Apple, tick khoảng 10 tới 15 triệu và khoảng trên 20 triệu. Hai khoảng giá phải OR với nhau trước, xong mới AND với hãng. Hàm `priceInAnyRange` ở trên gom chúng vào một Specification chính vì vậy, và trong SQL bạn thấy cặp ngoặc bao quanh. Nối bằng `.and().or()` thì mất cặp ngoặc đó, chuyện gì xảy ra để dành cho bài tập 1.

Nếu một điều kiện phải join sang bảng con, một sản phẩm có ba tag khớp sẽ hiện ba lần, nên thêm `query.distinct(true)`. Đừng fetch join bảng con trong câu có phân trang. Hibernate sẽ tải hết về rồi cắt trang trong RAM, chỉ để lại cảnh báo `HHH90003004` trong log.

Cuối cùng là thanh số trang. Link sang trang 2 phải mang theo mọi filter đang tick, còn khi khách đổi filter thì quay về trang 1.

## Cái giá của câu đếm

`Page` chạy thêm một câu `count(*)` để biết có bao nhiêu trang. Bảng vài chục nghìn dòng thì không đáng kể. Bảng vài triệu dòng với bộ lọc phức tạp thì câu đếm có khi lâu hơn cả câu lấy dữ liệu. Giao diện chỉ có nút "xem thêm" thì đổi sang `Slice`: nó lấy dư một dòng để biết còn nữa không, khỏi đếm.

Cả hai vẫn dùng `OFFSET`, tức database đọc rồi bỏ đi mọi dòng phía trước. Khách hiếm khi bấm tới trang 500, nhưng job xuất dữ liệu thì đi hết. Chỗ đó dùng keyset, `WHERE id < :lastId ORDER BY id DESC LIMIT 12`, sâu cỡ nào cũng nhanh như trang đầu, đổi lại không nhảy thẳng tới trang 37 được. [Bài về thiết kế REST API](https://steelreed.com/posts/thiet-ke-rest-api-nang-cao/) đi kỹ hơn phần này.

## Bài tập

### Bài 1: Lọc Apple mà ra Dell

AI ghép bộ lọc thế này: `Specification.where(factoryIn(f)).and(range1).or(range2)`, ghi chú "lọc hãng và hai khoảng giá". Với `factory=APPLE`, khoảng 10 tới 15 triệu và khoảng trên 20 triệu, kết quả có cả laptop Dell 25 triệu. Vì sao? Viết test bắt được lỗi này rồi sửa.

::::deep[Lời giải Bài 1]
Chuỗi đó sinh ra `factory IN ('APPLE') AND r1 OR r2`. AND được tính trước OR, nên mọi sản phẩm trên 20 triệu của hãng nào cũng khớp.

Test cần một MacBook 25 triệu và một Dell 25 triệu. Lọc `factory=APPLE&price=10-15-trieu,tren-20-trieu`, mong chỉ thấy MacBook. Dữ liệu test mà toàn Apple thì không bao giờ lộ lỗi.

Sửa bằng cách gom các khoảng giá vào một Specification với `cb.or(...)`, rồi `allOf(factoryIn(f), priceInAnyRange(ranges))`. Mở log SQL xem đã có ngoặc quanh hai khoảng chưa.
::::

### Bài 2: Page, Slice hay keyset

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
