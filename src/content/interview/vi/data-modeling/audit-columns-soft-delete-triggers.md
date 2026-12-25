---
title: "Audit columns, soft delete và trigger: dùng thế nào cho đúng?"
level: mid
access: pro
order: 220
subtopic: schema-patterns
tier: extended
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics, jpa-inheritance-strategies]
quiz:
  question: "Bảng `users` có `email UNIQUE` và soft delete bằng `deleted_at`. User xoá tài khoản rồi đăng ký lại cùng email. Chuyện gì xảy ra?"
  options:
    - "Lỗi trùng unique; cần unique có điều kiện, chỉ áp cho dòng chưa xoá"
    - "Thành công, vì DB tự bỏ qua dòng có `deleted_at` khi kiểm unique"
    - "Thành công, vì ORM tự lọc dòng đã xoá ở cả truy vấn lẫn constraint"
    - "Dòng cũ tự được xoá thật khi có insert trùng email"
  answer: 0
  why: "Dòng soft delete vẫn nằm trong bảng nên vẫn chiếm giá trị unique. DB không biết `deleted_at` nghĩa là gì; phải dùng unique có điều kiện (partial index) chỉ cho dòng chưa xoá."
  wrong:
    - "Với DB, `deleted_at` chỉ là một cột thường; unique index vẫn tính mọi dòng trong bảng."
    - "ORM chỉ thêm điều kiện lọc vào câu query nó sinh ra. Constraint do DB kiểm, ORM không can thiệp được."
    - "DB không tự xoá gì khi insert trùng: nó từ chối insert và trả lỗi unique."
---

## Trả lời ngắn

Bảng entity có bộ cột chuẩn `created_*`, `updated_*`, `version`, tuỳ chọn `deleted_at` để **xoá mềm**; nhưng đừng áp máy móc. **Trigger** chỉ cho việc nhỏ, thuần dữ liệu.

```mermaid
flowchart TD
  T{"Loại bảng?"} -->|"entity sửa được"| E["created_*, updated_*<br/>version"]
  E -->|"cần khôi phục"| S["+ deleted_at"]
  T -->|"sổ cái"| L["Chỉ created_*<br/>chặn UPDATE"]
  T -->|"event ra ngoài"| O["Outbox / CDC<br/>không trigger"]
```

**3 ý phải nói:**

1. Xoá mềm cần unique có điều kiện.
2. Sổ cái chỉ thêm, không sửa.
3. Trigger không gọi hệ thống ngoài.

## 1. Xoá mềm tốn gì?

Giống chuyển đồ vào thùng rác trên máy tính: còn khôi phục được, nhưng thùng rác vẫn chiếm chỗ và vẫn trùng tên.

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

- Không có unique có điều kiện thì user xoá rồi đăng ký lại cùng email sẽ lỗi trùng.
- **Mọi truy vấn** phải nhớ lọc `deleted_at IS NULL` (Hibernate có `@SoftDelete`).
- Yêu cầu "xoá thật" (GDPR) thì xoá mềm không đủ.

## 2. Bảng sổ cái khác gì?

Sai thì **ghi bút toán đảo**, không sửa. Bỏ `updated_*`, `version`; chặn sửa bằng quyền: `REVOKE UPDATE, DELETE` khỏi user của ứng dụng.

## 3. Trigger được và mất gì?

| Được | Mất |
|---|---|
| Không ai ghi lách được, kể cả script tay | logic ẩn khỏi code review |
| Hợp cho `updated_at`, bảng audit | ghi chậm hơn, khó test, khó debug |

Event ra hệ thống ngoài thì dùng **outbox** hoặc **CDC**, không dùng trigger.

## Câu hỏi nối tiếp

- **`updated_at` đặt ở app hay trigger?** App (`@LastModifiedDate`) dễ đọc nhưng script tay bỏ qua; trigger luôn đúng nhưng ẩn.
- **Audit nghiêm túc cần gì?** Ai đổi gì, giá trị cũ/mới: bảng history hoặc Hibernate Envers.
- **Bẫy:** "Xoá mềm là mặc định an toàn cho mọi bảng." Rất dễ quên lọc và lộ dữ liệu "đã xoá".
