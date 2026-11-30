---
title: "Vì sao không nên trả entity JPA thẳng ra API? Dùng DTO và projection thế nào?"
level: junior
access: free
order: 420
subtopic: spring-data-queries
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, put-vs-patch-rest-api]
---

## Trả lời ngắn

**Entity** là mô hình lưu trữ, **response** là hợp đồng API; buộc chúng vào nhau gây nhiều lỗi: lộ field nhạy cảm (`passwordHash`), đổi schema là vỡ API, Jackson chạm quan hệ LAZY gây N+1 hoặc `LazyInitializationException`, quan hệ hai chiều gây lặp vô hạn. Map sang **DTO** (Java `record`), hoặc query thẳng ra DTO bằng **projection** để chỉ SELECT cột cần.

## 1. Serialize entity hay gặp lỗi gì?

- **Lặp vô hạn / `StackOverflowError`**: `Order.items` → `OrderItem.order` → `Order`… `@JsonManagedReference`/`@JsonBackReference` hay `@JsonIgnore` chỉ vá triệu chứng.
- **`No serializer found for class ...ByteBuddyInterceptor`**: Jackson gặp proxy LAZY chưa load, cố serialize field nội bộ `hibernateLazyInitializer`.
- **Mỗi getter LAZY** Jackson gọi là một câu SELECT (OSIV bật) hoặc một exception (OSIV tắt).

## 2. Projection viết thế nào?

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 câu SQL, 3 cột
```

Ngoài constructor expression còn có **interface projection** (`interface OrderView { Long getId(); }`). Dùng với derived query (`List<OrderView> findByStatus(Status s)`), Hibernate chỉ SELECT đúng các cột có getter, thay vì kéo cả cột `TEXT`/`BLOB` nặng.

## 3. Khi nào dùng entity, khi nào projection?

| Tiêu chí | Entity | Projection DTO |
|---|---|---|
| Dùng cho | Sửa và lưu | Màn hình đọc, danh sách |
| Persistence context | Có, có snapshot | Không |
| Dirty checking | Có | Không |
| Số cột | Mọi cột | Chỉ cột cần |

## Tóm tắt

- Entity là lưu trữ, DTO là hợp đồng API: tách hai thứ.
- Trả entity gây lộ dữ liệu, N+1, lặp vô hạn, vỡ API khi đổi schema.
- Đọc: projection record + JPQL.
- Ghi: load entity, sửa, để dirty checking lưu.

## Câu hỏi nối tiếp

- **Map entity sang DTO ở đâu?** Trong service, bên trong transaction; MapStruct bớt code tay.
- **Interface projection có bẫy gì?** Open projection (`@Value` SpEL) hoặc property lồng nhau có thể load cả entity, mất lợi ích; ưu tiên record + JPQL.
- **Có cần DTO cho request không?** Có: tránh mass assignment (client gửi field không được phép như `role`).
- **Request và response có dùng chung một DTO?** Không nên: create, update và response thường khác field nhau; tách ra để mỗi endpoint có hình dạng riêng.
- **Bẫy:** "Thêm `@JsonIgnore` là đủ." Bạn vẫn biến cấu trúc DB thành hợp đồng API.

::::deep[Mỗi lớp làm gì quanh DTO, và bắt lỗi lazy loading sớm]
| Lớp | Việc | Không nên |
|---|---|---|
| Controller | Parse request, validate, chọn status code | Nghiệp vụ, `@Transactional` |
| Service | Nghiệp vụ, transaction, map entity → DTO | Biết về `HttpServletRequest` |
| Repository | Query, projection | Logic nghiệp vụ |

Tắt `spring.jpa.open-in-view` (Spring Boot mặc định bật và in cảnh báo lúc khởi động): truy cập quan hệ LAZY ngoài transaction sẽ ném lỗi ngay khi dev, thay vì thành N+1 ngầm trên production. Nhiều loại DTO thì MapStruct sinh code map lúc biên dịch, không dùng reflection.
::::
