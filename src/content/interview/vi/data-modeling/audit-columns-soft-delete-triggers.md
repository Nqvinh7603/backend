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

Bảng sửa được có `created_*`, `updated_*`, `version`; cần khôi phục thì thêm `deleted_at` để xoá mềm. Trigger chỉ dùng cho việc nhỏ nằm trọn trong DB.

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

## 1. Dòng soft delete vẫn chiếm giá trị unique

Khách xoá tài khoản rồi hôm sau đăng ký lại bằng đúng email cũ, và nhận lỗi trùng unique. Lệnh xoá chỉ ghi giờ vào `deleted_at`, dòng cũ vẫn còn và vẫn giữ email. Bỏ `UNIQUE` thường trên cột email, thay bằng unique index chỉ tính dòng chưa xoá:

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

Từ đó mọi câu query đều phải lọc `deleted_at IS NULL`. Hibernate tự thêm điều kiện này nếu entity có `@SoftDelete`, SQL viết tay thì phải tự nhớ. Yêu cầu xoá hẳn theo GDPR thì xoá mềm không đáp ứng được.

## 2. Bảng sổ cái chỉ INSERT, sai thì ghi bút toán đảo

Ghi nhầm 500.000 đồng thì thêm một bút toán −500.000, rồi ghi bút toán đúng. Không dòng nào bị sửa nên bảng bỏ được `updated_*` và `version`. Chặn bằng quyền: `REVOKE UPDATE, DELETE` khỏi user của ứng dụng.

## 3. Trigger hợp với `updated_at` và bảng audit

Trigger chạy cả khi có người sửa bằng script tay, nên hợp để ghi `updated_at` hoặc chép giá trị cũ sang bảng audit. Đổi lại, mỗi lệnh ghi chậm hơn, và logic nằm ngoài code ứng dụng nên khó review, khó test. Event gửi ra hệ thống khác thì dùng outbox hoặc CDC.

## Câu hỏi nối tiếp

- **`updated_at` đặt ở app hay trigger?** App (`@LastModifiedDate`) dễ đọc nhưng script tay bỏ qua; trigger luôn chạy nhưng khó thấy.
- **Muốn biết ai đổi gì?** Lưu người sửa, giá trị cũ và mới vào bảng history, hoặc dùng Hibernate Envers.
- **Bẫy:** Thêm `deleted_at` cho mọi bảng theo thói quen. Chỉ cần một câu query quên lọc là dữ liệu khách đã xoá hiện lại trên màn hình.
