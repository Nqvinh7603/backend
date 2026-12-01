---
title: "JPA Specification là gì, khác query method ở đâu và dùng cho bộ lọc động thế nào?"
level: mid
access: pro
order: 440
subtopic: spring-data-queries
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
---

## Trả lời ngắn

**Query method** (`findByStatusAndPriceBetween`) dựng từ tên method, hợp với truy vấn cố định. **`Specification`** là các mảnh điều kiện Criteria API **ghép lúc runtime** bằng `and`/`or`, hợp với màn hình nhiều bộ lọc tuỳ chọn mà không phải viết 2^n method.

```mermaid
flowchart TD
  F["form: giá, hãng, tag"] --> S["mỗi bộ lọc<br/>một Specification"]
  S --> N{"Tham số rỗng?"}
  N -->|"có"| X["trả null: bỏ điều kiện"]
  N -->|"không"| W["ghép and, or<br/>lúc runtime"]
  W --> Q["repo.findAll spec, pageable"]
```

**3 ý phải nói:**

1. **Query method** cho truy vấn cố định, **`@Query`** cho JPQL tường minh, **`Specification`** cho bộ lọc động; trả **`null`** để bỏ điều kiện.
2. **OR trong cùng nhóm, AND giữa các nhóm**: `(giá A OR giá B) AND hãng IN (...)`.
3. Lọc theo bảng con bằng join làm **trùng dòng, sai tổng**; dùng subquery **`EXISTS`** thay vì `distinct`.

## 1. Ba cách khai báo truy vấn khác nhau thế nào?

| Cách | Hợp với | Ghi chú |
|---|---|---|
| Query method | Ít điều kiện, cố định | Sai tên thì app lỗi lúc khởi động (fail fast) |
| `@Query` | JPQL/SQL tường minh | Có cả tên `findBy...` lẫn `@Query` thì `@Query` thắng |
| `Specification` | Bộ lọc động | Ghép điều kiện lúc runtime |

## 2. Viết Specification thế nào?

```java
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
static Specification<Product> priceIn(List<PriceRange> rs) {
    return (root, q, cb) -> rs.isEmpty() ? null : cb.or(rs.stream()
        .map(r -> cb.between(root.get("price"), r.min(), r.max())).toArray(Predicate[]::new));
}
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable); // repo extends JpaSpecificationExecutor
```

Trả **`null`** nghĩa là bỏ qua điều kiện đó.

## 3. Ghép AND/OR thế nào cho đúng?

**OR trong cùng một nhóm, AND giữa các nhóm.** Hai khoảng giá và hai hãng:

```sql
(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')
```

Lỗi hay gặp: AND tất cả (không ra gì), OR tất cả (ra quá nhiều), quên ngoặc khi viết SQL tay.

## 4. Lọc theo bảng con có bẫy gì?

`root.join("tags")` làm mỗi dòng cha lặp lại theo số dòng con khớp: **trang bị trùng, tổng số sai**.

- **Sửa tạm**: `query.distinct(true)`.
- **Sửa tốt hơn**: subquery **`EXISTS`**, không nhân dòng.

## Câu hỏi nối tiếp

- **Tránh gõ sai tên field?** Dùng JPA metamodel (`Product_.price`), sai là lỗi biên dịch.
- **`fetch join` kèm phân trang?** Hibernate cảnh báo HHH90003004 và phân trang trong bộ nhớ; phân trang id trước rồi nạp chi tiết, hoặc `@EntityGraph`/batch fetch.
- **Lựa chọn khác?** Querydsl, jOOQ.
- **Bẫy:** "`distinct` là cách sửa chuẩn cho trùng dòng." Nó che triệu chứng và tốn sort; `EXISTS` thường đúng và nhanh hơn.

::::deep[Criteria API bên dưới và Spring Data JPA 4]
`Specification` chỉ là một lambda nhận `Root`, `CriteriaQuery`, `CriteriaBuilder` của **Criteria API** (API chuẩn của JPA để dựng truy vấn bằng code). Khi cần thứ Specification không làm được, như chọn cột tuỳ ý, `GROUP BY`, hay query nhiều bảng không có quan hệ map sẵn, viết Criteria trực tiếp trong custom repository qua `EntityManager.getCriteriaBuilder()`. Spring Data JPA 4.0 thêm `PredicateSpecification` (chỉ nhận `From` và `CriteriaBuilder`, dùng chung cho select, update, delete) cùng `UpdateSpecification`, `DeleteSpecification`.
::::

::::deep[Đếm dòng con trên trang danh sách]
Trang admin cần hiện "đơn này có bao nhiêu dòng hàng" thì đừng nạp collection rồi gọi `size()`. Dùng subquery đếm hoặc `GROUP BY` trả về projection DTO: một câu SQL, không N+1, không đưa entity vào persistence context. `JpaSpecificationExecutor` cũng hỗ trợ projection qua `findBy(spec, q -> q.as(Dto.class).page(pageable))`.
::::
