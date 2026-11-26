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

Bảng entity thường có bộ cột chuẩn: `id`, `created_at`, `created_by`, `updated_at`, `updated_by`, `version` (optimistic lock) và có thể `deleted_at` cho soft delete. Không áp máy móc: bảng sổ cái chỉ thêm, không sửa, nên chỉ cần `created_*`. Soft delete giữ được lịch sử nhưng làm mọi truy vấn và unique constraint phức tạp hơn. Trigger hợp cho việc nhỏ, thuần dữ liệu, phải đúng bất kể ai ghi — như `updated_at` hay bảng audit — không hợp cho logic nghiệp vụ.

## Giải thích sâu

### Soft delete

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
-- unique chỉ áp cho bản ghi còn sống
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

Cái giá: mọi query phải nhớ `WHERE deleted_at IS NULL` (Hibernate 6 có `@SoftDelete`, hoặc view), FK vẫn trỏ được vào dòng "đã xoá", bảng phình. MySQL không có partial index nên hay dùng cột sinh để làm unique. Nếu mục đích chỉ là khôi phục/audit, cân nhắc chuyển dòng sang bảng archive hoặc history thay vì soft delete. Yêu cầu GDPR "xoá thật" thì soft delete không đủ.

### Sổ cái (ledger)

Sai thì ghi bút toán đảo, không sửa. Bỏ `updated_*` và `version` vì chúng ngầm cho phép sửa; biến quy ước thành ràng buộc: `REVOKE UPDATE, DELETE` khỏi role ứng dụng hoặc trigger chặn.

### Trigger

- Ưu: không ai ghi lách được (kể cả script tay).
- Rủi ro: logic ẩn khỏi code review; mỗi câu ghi chậm thêm (MySQL chạy cho từng dòng); trigger gọi trigger khó debug; bulk load và migration bị ảnh hưởng; khó test, khó chuyển DB.
- Tránh dùng để gọi hệ thống ngoài hay phát event — dùng outbox hoặc CDC.

## Mẹo trả lời / Câu hỏi nối tiếp

- `updated_at` từ ứng dụng (`@UpdateTimestamp`, JPA auditing) dễ đọc hơn, nhưng script tay sẽ bỏ qua; trigger thì không.
- `version` + `@Version` chống lost update giữa hai người sửa cùng bản ghi.
- Ý Senior: audit nghiêm túc (ai đổi gì, giá trị cũ/mới) nên là bảng history hoặc CDC sang kho riêng, không chỉ `updated_by`.
- **Hiểu lầm thường gặp:** soft delete là mặc định an toàn cho mọi bảng — nó dễ gây bug lọc thiếu và lộ dữ liệu "đã xoá".
