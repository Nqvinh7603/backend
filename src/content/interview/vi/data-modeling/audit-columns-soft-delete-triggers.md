---
title: "Audit columns, soft delete và trigger: dùng thế nào cho đúng?"
level: mid
access: pro
order: 1080
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics]
---

## Trả lời ngắn

Bảng entity thường có bộ cột chuẩn: `id`, `created_at`, `created_by`, `updated_at`, `updated_by`, `version` (optimistic lock), có thể thêm `deleted_at` cho **soft delete** (xoá mềm). **Không áp máy móc**: sổ cái chỉ thêm, không sửa, nên chỉ cần `created_*`. **Trigger** hợp cho việc nhỏ, thuần dữ liệu, phải đúng bất kể ai ghi; không hợp cho logic nghiệp vụ.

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

## Tóm tắt

- Cột chuẩn: `created_*`, `updated_*`, `version`, tuỳ chọn `deleted_at`.
- Soft delete: unique có điều kiện, lọc ở mọi truy vấn; không thay được xoá thật.
- Sổ cái: chỉ thêm, chặn sửa bằng quyền.
- Trigger cho việc nhỏ thuần dữ liệu; event ra ngoài dùng outbox/CDC.

## Câu hỏi nối tiếp

- **`version` để làm gì?** Kết hợp `@Version` chống lost update khi hai người sửa cùng bản ghi.
- **Audit nghiêm túc cần gì?** Ai đổi gì, giá trị cũ/mới: bảng history hoặc CDC sang kho riêng, không chỉ `updated_by`.
- **Bẫy:** "Soft delete là mặc định an toàn cho mọi bảng." Nó dễ gây bug lọc thiếu và lộ dữ liệu "đã xoá".
