---
title: "Thiết kế dữ liệu multi-tenant: chung bảng có tenant_id, schema mỗi tenant hay database mỗi tenant?"
level: senior
access: pro
order: 1280
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
---

## Trả lời ngắn

Ba mức cách ly tăng dần: chung bảng với `tenant_id`, schema riêng mỗi tenant, database riêng mỗi tenant. Cách ly càng cao càng an toàn, dễ backup/xoá từng tenant và tránh noisy neighbor, nhưng vận hành càng đắt. Thực tế thường kết hợp: tenant nhỏ ở chung bảng, tenant lớn hoặc có yêu cầu pháp lý tách riêng.

## Giải thích sâu

| | Chung bảng | Schema/tenant | DB/tenant |
|---|---|---|---|
| Số tenant | hàng chục nghìn+ | hàng trăm–nghìn | hàng chục–trăm |
| Migration | 1 lần | N lần | N lần |
| Rủi ro lộ dữ liệu | cao (quên `WHERE`) | thấp | rất thấp |
| Backup/restore 1 tenant | khó | được | dễ |
| Noisy neighbor | có | có (cùng server) | tách được |

### Chung bảng làm cho đúng

- `tenant_id` đứng đầu khoá chính và mọi index: `PRIMARY KEY (tenant_id, id)`; dùng luôn làm shard key khi cần scale.
- Đừng dựa vào lập trình viên nhớ `WHERE tenant_id`: dùng Row-Level Security của PostgreSQL, hoặc Hibernate `@TenantId` (Hibernate 6) / filter ở tầng repository.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
-- mỗi transaction: SET LOCAL app.tenant_id = '42';
```

- Giới hạn tài nguyên theo tenant (rate limit, quota) để một tenant không làm chậm tất cả.

### Schema/DB mỗi tenant

Catalog phình khi hàng nghìn schema; migration phải chạy N lần và theo dõi tenant nào lỗi; pool connection theo tenant dễ làm số connection tăng vọt. Hợp với khách enterprise cần data residency, khoá mã hoá riêng, hoặc SLA riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Chuyển một tenant lớn ra DB riêng thế nào?" — copy theo `tenant_id` + CDC, cutover, đổi bảng định tuyến tenant → DB.
- Báo cáo xuyên tenant đẩy sang kho phân tích thay vì quét DB vận hành.
- Ý Senior: thiết kế có bảng định tuyến tenant → vị trí ngay từ đầu, để đổi mô hình cho từng tenant về sau.
- **Hiểu lầm thường gặp:** `SET` cấp session cho tenant id an toàn với PgBouncer transaction mode — phải dùng `SET LOCAL`.
