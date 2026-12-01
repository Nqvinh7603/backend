---
title: "Audit columns, soft delete và trigger: dùng thế nào cho đúng?"
level: mid
access: pro
order: 220
subtopic: schema-patterns
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics, jpa-inheritance-strategies]
quiz:
  question: "Bảng `users` có `email UNIQUE` và soft delete bằng `deleted_at`. User xoá tài khoản rồi đăng ký lại cùng email. Chuyện gì xảy ra?"
  options:
    - "Lỗi trùng unique; cần unique có điều kiện, chỉ áp cho dòng chưa xoá"
    - "Thành công, vì DB tự bỏ qua dòng có `deleted_at` khi kiểm unique"
    - "Thành công, vì ORM tự lọc dòng đã xoá ở cả truy vấn lẫn ràng buộc"
    - "Dòng cũ tự được xoá thật khi có insert trùng email"
  answer: 0
  why: "Dòng soft delete vẫn nằm trong bảng nên vẫn chiếm giá trị unique. DB không biết `deleted_at` nghĩa là gì; phải dùng unique có điều kiện (partial index) chỉ cho dòng chưa xoá."
---

## Trả lời ngắn

Bảng entity có bộ cột chuẩn `created_*`, `updated_*`, `version`, tuỳ chọn `deleted_at` cho **soft delete**; nhưng **không áp máy móc**. **Trigger** chỉ cho việc nhỏ, thuần dữ liệu.

```mermaid
flowchart TD
  T{"Loại bảng?"} -->|"entity sửa được"| E["created_*, updated_*<br/>version"]
  E -->|"cần khôi phục"| S["+ deleted_at"]
  T -->|"sổ cái"| L["Chỉ created_*<br/>chặn UPDATE"]
  T -->|"event ra ngoài"| O["Outbox / CDC<br/>không trigger"]
```

**3 ý phải nói:**

1. Cột chuẩn: **`created_*`, `updated_*`, `version`**; **soft delete** cần unique có điều kiện và lọc ở mọi truy vấn, không thay được xoá thật.
2. **Sổ cái** chỉ thêm, không sửa: chỉ cần `created_*`, chặn sửa bằng **quyền**.
3. **Trigger** cho việc nhỏ thuần dữ liệu; logic nghiệp vụ và event ra ngoài dùng **outbox/CDC**.

## 1. Soft delete tốn gì?

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
-- unique chỉ áp cho bản ghi còn sống
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

- **Mọi truy vấn** phải nhớ `WHERE deleted_at IS NULL` (Hibernate 6 có `@SoftDelete`, hoặc dùng view).
- **FK vẫn trỏ được** vào dòng "đã xoá"; bảng phình.
- **MySQL không có partial index**: hay dùng cột sinh (generated column) để làm unique.
- **GDPR "xoá thật"**: soft delete không đủ.

Nếu chỉ cần khôi phục/audit, cân nhắc chuyển dòng sang bảng **archive/history**.

## 2. Bảng sổ cái (ledger) khác gì?

Sai thì **ghi bút toán đảo**, không sửa. Bỏ `updated_*` và `version` vì chúng ngầm cho phép sửa. Biến quy ước thành ràng buộc: `REVOKE UPDATE, DELETE` khỏi role ứng dụng, hoặc trigger chặn.

## 3. Trigger được và mất gì?

| Được | Mất |
|---|---|
| Không ai ghi lách được, kể cả script tay | Logic ẩn khỏi code review |
| Hợp cho `updated_at`, bảng audit | Mỗi câu ghi chậm thêm (MySQL chạy cho từng dòng) |
| | Trigger gọi trigger khó debug; ảnh hưởng bulk load, migration; khó test, khó chuyển DB |

**Không dùng trigger để gọi hệ thống ngoài** hay phát event: dùng outbox hoặc CDC.

## 4. `updated_at` đặt ở ứng dụng hay trigger?

- **Ứng dụng** (`@UpdateTimestamp`, JPA auditing): dễ đọc, nhưng script tay bỏ qua.
- **Trigger**: luôn đúng, nhưng ẩn.

## Câu hỏi nối tiếp

- **`version` để làm gì?** Kết hợp `@Version` chống lost update khi hai người sửa cùng bản ghi.
- **Audit nghiêm túc cần gì?** Ai đổi gì, giá trị cũ/mới: bảng history hoặc CDC sang kho riêng, không chỉ `updated_by`.
- **Spring Data JPA auditing cần gì?** `@EnableJpaAuditing`, entity gắn `AuditingEntityListener` (qua `@MappedSuperclass` chung) và bean `AuditorAware` trả người đang thao tác; bulk `@Modifying` update và SQL tay không được audit.
- **Bẫy:** "Soft delete là mặc định an toàn cho mọi bảng." Nó dễ gây bug lọc thiếu và lộ dữ liệu "đã xoá".

::::deep[Cài JPA auditing và các chỗ nó không chạy]
```java
@Configuration @EnableJpaAuditing          // class riêng, không đặt trên @SpringBootApplication
class JpaAuditingConfig {}

@MappedSuperclass @EntityListeners(AuditingEntityListener.class)
public abstract class BaseEntity {
    @CreatedDate @Column(updatable = false) private Instant createdAt;
    @LastModifiedDate private Instant updatedAt;
    @CreatedBy @Column(updatable = false) private String createdBy;
    @LastModifiedBy private String updatedBy;
}
```

- `AuditorAware` đọc `SecurityContextHolder`, trả `"system"` cho job/consumer không có user; lưu id thay vì username (username có thể đổi).
- Không chạy với `@Modifying @Query("update ...")`, native SQL, script migration; entity không đổi gì thì không có UPDATE nên `updatedAt` giữ nguyên. Cần đúng tuyệt đối thì `DEFAULT now()` hoặc trigger ở DB.
- `@EnableJpaAuditing` trên class `@SpringBootApplication` làm test slice như `@WebMvcTest` lỗi khởi động.
- Dùng `Instant`, không `LocalDateTime`. `@LastModifiedDate` cũng được điền khi tạo mới (`modifyOnCreate = true`).
- `@CreationTimestamp`/`@UpdateTimestamp` của Hibernate chỉ lo thời gian; cần giá trị cũ/mới thì Hibernate Envers, bảng history hoặc CDC.
::::
