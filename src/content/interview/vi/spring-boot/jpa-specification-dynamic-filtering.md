---
title: "JPA Specification là gì, khác query method ở đâu và dùng cho bộ lọc động thế nào?"
level: mid
access: pro
order: 270
tags: [jpa, specification, spring-data, filtering]
posts: [phan-trang-va-loc-dong-jpa-specification, gio-hang-va-dat-hang-spring]
related: [spring-data-pagination-pageable, slow-search-pagination-large-table, jpa-lazyinitializationexception-osiv]
---

## Trả lời ngắn

Query method (`findByStatusAndPriceBetween`) được Spring Data phân tích từ tên method lúc khởi động, hợp cho truy vấn cố định ít điều kiện. `@Query` khai báo JPQL/SQL tường minh và thắng nếu method vừa có tên kiểu `findBy...` vừa có `@Query`. `Specification` là các mảnh điều kiện dựng bằng Criteria API, ghép bằng `and`/`or` lúc runtime, nên hợp cho màn hình tìm kiếm nhiều bộ lọc tuỳ chọn mà không phải viết 2^n method.

## Giải thích sâu

```java
static Specification<Product> priceIn(List<PriceRange> ranges) {
    return (root, q, cb) -> ranges.isEmpty() ? null : cb.or(ranges.stream()
        .map(r -> cb.between(root.get("price"), r.min(), r.max()))
        .toArray(Predicate[]::new));
}
static Specification<Product> brandIn(List<String> brands) {
    return (root, q, cb) -> brands.isEmpty() ? null : root.get("brand").in(brands);
}
// repo extends JpaSpecificationExecutor<Product>
repo.findAll(priceIn(f.prices()).and(brandIn(f.brands())), pageable);
```

Logic lọc đúng: **OR trong cùng một nhóm, AND giữa các nhóm**. Hai khoảng giá và hai hãng nghĩa là `(price BETWEEN 1 AND 5 OR price BETWEEN 10 AND 20) AND brand IN ('A','B')`. Lỗi hay gặp là AND tất cả (không ra kết quả) hoặc OR tất cả (ra quá nhiều), hoặc quên ngoặc khi viết SQL tay. Trả `null` từ một Specification nghĩa là bỏ qua điều kiện đó.

Bẫy join: lọc theo bảng con (`root.join("tags")`) tạo ra mỗi dòng cha lặp lại theo số dòng con khớp, nên trang bị trùng và tổng số sai. Sửa: `query.distinct(true)`, hoặc tốt hơn là dùng subquery `EXISTS` để không nhân dòng. Với `fetch join` kèm phân trang, Hibernate cảnh báo HHH90003004 và phân trang trong bộ nhớ; hãy phân trang id trước rồi nạp chi tiết, hoặc dùng `@EntityGraph`/batch fetch. Cần hiện số dòng của mỗi đơn trên trang admin thì dùng subquery đếm hoặc `GROUP BY` trên projection DTO, không nạp collection.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: dùng JPA metamodel (`Product_.price`) để tránh chuỗi tên field sai mà chỉ lộ ra lúc runtime.
- Ý ghi điểm: query method sai tên làm app fail lúc khởi động, đó là ưu điểm (fail fast).
- Các lựa chọn khác: Querydsl, jOOQ, hoặc `JpaSpecificationExecutor` với projection trong Spring Data 3.x.
- **Hiểu lầm thường gặp:** "`distinct` là cách sửa chuẩn cho trùng dòng". Nó che triệu chứng và tốn sort; `EXISTS` thường đúng và nhanh hơn.
