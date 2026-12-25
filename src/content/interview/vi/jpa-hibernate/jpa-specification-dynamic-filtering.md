---
title: "JPA Specification là gì, khác query method ở đâu và dùng cho bộ lọc động thế nào?"
level: mid
access: pro
order: 440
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

**Query method** dựng từ tên method, hợp truy vấn cố định. **`Specification`** là mảnh điều kiện **ghép lúc chạy** bằng `and`/`or`, hợp bộ lọc tuỳ chọn.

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

## 1. Viết Specification thế nào?

Giống lắp các mảnh lego: mỗi bộ lọc là một mảnh, người dùng chọn mảnh nào thì ghép mảnh đó.

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

Repository cần kế thừa `JpaSpecificationExecutor`.

## 2. Ghép AND/OR thế nào cho đúng?

Hai khoảng giá và hai hãng nghĩa là:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

AND tất cả thì không ra kết quả, OR tất cả thì ra quá nhiều.

## 3. Lọc theo bảng con có bẫy gì?

Join sang `tags` làm mỗi sản phẩm lặp lại theo số tag khớp: **trang bị trùng, tổng số sai**. Dùng subquery `EXISTS`, không nhân dòng; `distinct` chỉ che triệu chứng.

## Câu hỏi nối tiếp

- **Tránh gõ sai tên field?** Dùng metamodel (`Product_.price`), sai là lỗi biên dịch.
- **Lựa chọn khác Specification?** Querydsl, jOOQ.
- **Bẫy:** "Derived query truyền `null` là bỏ qua điều kiện." Nó thành `IS NULL`, không phải bỏ qua.
