---
title: "Auditing trong Spring Data JPA với @CreatedDate, @LastModifiedDate, @CreatedBy dùng thế nào và có bẫy gì?"
level: mid
access: free
order: 190
tags: [auditing, spring-data-jpa, entity]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [audit-columns-soft-delete-triggers, jpa-inheritance-strategies, spring-data-jpa-derived-query-jpql-modifying]
---

## Trả lời ngắn

**JPA auditing** tự điền `createdAt`, `updatedAt`, `createdBy`, `updatedBy` mỗi lần entity được lưu, thay vì rải `setCreatedAt(now())` khắp service (dễ quên, không nhất quán). Cần ba thứ: **`@EnableJpaAuditing`**, entity gắn **`AuditingEntityListener`** (thường qua một `@MappedSuperclass` chung), và bean **`AuditorAware`** để biết "ai" đang thao tác. Nó chạy qua **callback vòng đời JPA**, nên câu UPDATE hàng loạt và SQL tay **không được audit**.

## 1. Cài đặt thế nào?

```java
@Configuration @EnableJpaAuditing
class JpaAuditingConfig {}

@MappedSuperclass @EntityListeners(AuditingEntityListener.class)
public abstract class BaseEntity {
    @CreatedDate @Column(updatable = false) private Instant createdAt;
    @LastModifiedDate private Instant updatedAt;
    @CreatedBy @Column(updatable = false) private String createdBy;
    @LastModifiedBy private String updatedBy;
}
```

`@MappedSuperclass` cho các entity con kế thừa cột mà không tạo bảng riêng.

## 2. "Ai đang thao tác" lấy từ đâu?

```java
@Component
class SecurityAuditorAware implements AuditorAware<String> {
    public Optional<String> getCurrentAuditor() {
        return Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
            .filter(Authentication::isAuthenticated).map(Authentication::getName)
            .or(() -> Optional.of("system"));      // job, consumer không có user
    }
}
```

## 3. Khi nào auditing không chạy?

| Trường hợp | Vì sao |
|---|---|
| `@Modifying @Query("update ...")` | Bỏ qua entity và callback |
| Native SQL, script migration | Không đi qua JPA |
| Entity không đổi gì | Không có UPDATE nên `updatedAt` giữ nguyên |

Cần đúng tuyệt đối bất kể ai ghi thì đặt `DEFAULT now()` hoặc trigger ở DB.

## 4. Có bẫy gì khi cấu hình?

- **`@EnableJpaAuditing` đặt trên class `@SpringBootApplication`**: test slice như `@WebMvcTest` không có JPA sẽ lỗi khởi động; đặt ở class cấu hình riêng như trên.
- **Kiểu thời gian**: dùng `Instant` (hoặc `OffsetDateTime`); `LocalDateTime` không có múi giờ, lệch khi server đổi timezone.
- **`@LastModifiedDate` cũng được điền khi tạo mới** (mặc định `modifyOnCreate = true`), nên lúc đầu `updatedAt = createdAt`.

## Tóm tắt

- Auditing tự điền thời điểm và người tạo/sửa.
- `@EnableJpaAuditing` + `AuditingEntityListener` + `AuditorAware`.
- Base class `@MappedSuperclass`, `updatable = false` cho cột created.
- Bulk update và SQL tay không được audit.

## Câu hỏi nối tiếp

- **Khác `@CreationTimestamp`/`@UpdateTimestamp` của Hibernate?** Hai annotation đó chỉ lo thời gian và gắn với Hibernate; Spring Data auditing có thêm "ai" và dùng chung cho các module Spring Data khác.
- **Muốn biết giá trị cũ, giá trị mới?** Cột audit chỉ giữ lần sửa cuối; cần lịch sử thì dùng Hibernate Envers, bảng history hoặc CDC.
- **Lưu `createdBy` là username hay id?** Id ổn định hơn; username có thể đổi.
- **Bẫy:** "Có auditing thì `updatedAt` luôn đúng." Chỉ đúng với thao tác đi qua entity.
