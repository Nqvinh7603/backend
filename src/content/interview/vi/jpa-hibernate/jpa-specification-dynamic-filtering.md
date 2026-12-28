---
title: "JPA Specification là gì, khác query method ở đâu và dùng cho bộ lọc động thế nào?"
level: mid
access: pro
order: 460
subtopic: spring-data-queries
tier: extended
tags: [jpa, specification, spring-data, filtering]
posts: [phan-trang-va-loc-dong-jpa-specification, gio-hang-va-dat-hang-spring]
related: [spring-data-pagination-pageable, slow-search-pagination-large-table, jpa-lazyinitializationexception-osiv]
quiz:
  question: "Màn hình tìm sản phẩm có 5 bộ lọc tuỳ chọn, người dùng bật tắt tuỳ ý. Cách khai báo truy vấn nào hợp nhất?"
  options:
    - "Mỗi tổ hợp bộ lọc viết một query method `findBy...`"
    - "Mỗi điều kiện một `Specification`, trả `null` khi không lọc, ghép bằng `and`"
    - "Một `@Query` JPQL nối chuỗi điều kiện theo input"
    - "Một derived query đủ 5 điều kiện, truyền `null` để bỏ qua"
  answer: 1
  why: "`Specification` ghép điều kiện lúc runtime và `null` nghĩa là bỏ qua. Query method cần 2^5 method, nối chuỗi vào JPQL dễ dính injection, còn derived query coi `null` là `IS NULL` chứ không bỏ qua."
  wrong:
    - "5 bộ lọc tuỳ chọn cho ra `2^5 = 32` tổ hợp; thêm một bộ lọc là số method gấp đôi."
    - "`@Query` là chuỗi cố định lúc biên dịch, không nối theo input được; còn tự nối chuỗi JPQL thì dễ dính injection."
    - "Derived query hiểu tham số `null` là điều kiện `IS NULL`, không phải bỏ qua, nên kết quả gần như luôn rỗng."
---

## Trả lời ngắn

Query method dựng truy vấn từ tên method, hợp điều kiện cố định. `Specification` là điều kiện viết riêng, ghép lúc chạy bằng `and`/`or`, hợp bộ lọc tuỳ chọn.

```mermaid
flowchart TD
  F["form: giá, hãng, tag"] --> S["mỗi bộ lọc<br/>một Specification"]
  S --> N{"Người dùng bỏ trống?"}
  N -->|"có"| X["trả null: bỏ điều kiện"]
  N -->|"không"| W["ghép and, or"]
```

**3 ý phải nói:**

1. Trả `null` để bỏ một điều kiện.
2. OR trong một nhóm, AND giữa các nhóm.
3. Lọc theo bảng con thì dùng `EXISTS`, không join.

## 1. Năm bộ lọc tuỳ chọn cần 32 query method

Trang tìm sản phẩm có năm ô lọc, ô nào cũng bỏ trống được, vậy có 2^5 = 32 tổ hợp. Không ai muốn viết `findBy...` cho từng tổ hợp, và thêm một ô nữa là thành 64. Với `Specification`, mỗi ô lọc là một hàm, repository kế thừa thêm `JpaSpecificationExecutor`:

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

Người dùng không chọn hãng nào thì lambda trả `null`, và câu SQL không có điều kiện về hãng. Truy vấn có điều kiện cố định thì vẫn nên dùng query method vì ngắn hơn.

## 2. Ghép OR trong nhóm, AND giữa các nhóm

Người dùng tick hai khoảng giá và hai hãng. Câu `WHERE` đúng là:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

Nếu nối tất cả bằng AND thì không có sản phẩm nào, vì một giá không thể nằm trong cả hai khoảng. Nối tất cả bằng OR thì hãng khác cũng lọt vào.

## 3. Join bảng `tags` làm sản phẩm bị lặp

Một sản phẩm khớp ba tag sẽ ra ba dòng sau khi join. Trang kết quả bị trùng và tổng số đếm sai. Subquery `EXISTS` chỉ hỏi có tag khớp hay không nên mỗi sản phẩm vẫn một dòng. `distinct` bỏ được dòng trùng, nhưng DB vẫn phải tạo ra chúng rồi mới lọc.

## Câu hỏi nối tiếp

- **Tránh gõ sai tên field?** Dùng metamodel (`Product_.price`), gõ sai là lỗi biên dịch.
- **Lựa chọn khác Specification?** Querydsl, jOOQ.
- **Bẫy:** Truyền `null` vào `findByBrand` không bỏ qua điều kiện. Nó thành `brand IS NULL`, nên kết quả gần như luôn rỗng.
