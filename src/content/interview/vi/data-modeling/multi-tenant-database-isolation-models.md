---
title: "Thiết kế dữ liệu multi-tenant: chung bảng có tenant_id, schema mỗi tenant hay database mỗi tenant?"
level: senior
access: pro
order: 450
subtopic: domain-cases
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
quiz:
  question: "SaaS dùng chung bảng, mỗi dòng có `tenant_id`. Rủi ro lớn nhất cần chặn là gì?"
  options:
    - "Không có, vì khoá ngoại `tenant_id` tự lọc theo tenant đang đăng nhập"
    - "Chỉ là noisy neighbor; đặt `tenant_id` cuối khoá chính là giải quyết xong"
    - "Một truy vấn quên lọc `tenant_id` làm lộ dữ liệu; chặn bằng RLS hoặc filter tự động"
    - "Schema không đổi được nữa, nên phải chuyển sang database mỗi tenant ngay"
  answer: 2
  why: "Chung bảng nghĩa là mọi tenant chỉ cách nhau một điều kiện `WHERE`; quên một lần là lộ dữ liệu. FK không lọc gì cả, và `tenant_id` nên đứng đầu khoá chứ không phải cuối."
---

## Trả lời ngắn

Ba mức cách ly tăng dần: **chung bảng với `tenant_id`**, **schema riêng**, **database riêng**; càng cách ly càng an toàn, tránh **noisy neighbor**, nhưng **vận hành càng đắt**. Thực tế thường **kết hợp**.

```mermaid
flowchart TD
  R["Request có tenant"] --> M["Bảng định tuyến<br/>tenant → vị trí"]
  M -->|"tenant nhỏ"| S["Chung bảng<br/>tenant_id + RLS"]
  M -->|"tenant lớn"| SC["Schema riêng"]
  M -->|"pháp lý"| D["Database riêng"]
```

**3 ý phải nói:**

1. Chung bảng → schema riêng → DB riêng: **an toàn tăng, chi phí vận hành tăng**.
2. Chung bảng: **`tenant_id` đầu khoá**, chặn quên `WHERE` bằng **RLS** hoặc filter tự động.
3. Tenant lớn hoặc có yêu cầu pháp lý thì tách riêng; có **bảng định tuyến tenant → vị trí** ngay từ đầu.

## 1. Ba mô hình so với nhau thế nào?

| Tiêu chí | Chung bảng | Schema/tenant | DB/tenant |
|---|---|---|---|
| Số tenant hợp lý | Hàng chục nghìn trở lên | Hàng trăm–nghìn | Hàng chục–trăm |
| Migration | 1 lần | N lần | N lần |
| Rủi ro lộ dữ liệu | Cao (quên `WHERE`) | Thấp | Rất thấp |
| Backup/restore 1 tenant | Khó | Được | Dễ |
| Noisy neighbor | Có | Có (cùng server) | Tách được |

## 2. Chung bảng làm sao cho đúng?

- **`tenant_id` đứng đầu** PK và mọi index: `PRIMARY KEY (tenant_id, id)`; dùng luôn làm shard key khi cần scale.
- **Không dựa vào việc nhớ `WHERE tenant_id`**: dùng Row-Level Security, hoặc Hibernate `@TenantId` / filter ở tầng repository.
- **Quota, rate limit theo tenant** để một tenant không làm chậm tất cả.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
-- mỗi transaction: SET LOCAL app.tenant_id = '42';
```

## 3. Schema/DB mỗi tenant có khó gì?

- **Catalog phình** khi có hàng nghìn schema.
- **Migration chạy N lần**, phải theo dõi tenant nào lỗi.
- **Pool connection theo tenant** làm số connection tăng vọt.

Hợp với khách enterprise cần **data residency** (dữ liệu nằm ở nước nhất định), khoá mã hoá riêng hoặc SLA riêng.

## Câu hỏi nối tiếp

- **Chuyển một tenant lớn ra DB riêng thế nào?** Copy theo `tenant_id` + CDC, cutover, đổi bảng định tuyến tenant → DB.
- **Báo cáo xuyên tenant chạy ở đâu?** Kho phân tích, không quét DB vận hành.
- **Bẫy:** Dùng `SET` cấp session cho tenant id sau PgBouncer transaction mode. Phải dùng `SET LOCAL`.
