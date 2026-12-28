---
status: hidden
title: "Thiết kế dữ liệu multi-tenant: chung bảng có tenant_id, schema mỗi tenant hay database mỗi tenant?"
level: senior
access: pro
order: 450
subtopic: domain-cases
tier: extended
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
quiz:
  question: "SaaS dùng chung bảng, mỗi dòng có `tenant_id`. Rủi ro lớn nhất cần chặn là gì?"
  options:
    - "Không có, vì foreign key `tenant_id` tự lọc theo tenant đang đăng nhập"
    - "Chỉ là noisy neighbor; đặt `tenant_id` cuối primary key là giải quyết xong"
    - "Một truy vấn quên lọc `tenant_id` làm lộ dữ liệu; chặn bằng RLS hoặc filter tự động"
    - "Schema không đổi được nữa, nên phải chuyển sang database mỗi tenant ngay"
  answer: 2
  why: "Chung bảng nghĩa là mọi tenant chỉ cách nhau một điều kiện `WHERE`; quên một lần là lộ dữ liệu. FK không lọc gì cả, và `tenant_id` nên đứng đầu khoá chứ không phải cuối."
  wrong:
    - "Foreign key chỉ kiểm giá trị có tồn tại, không lọc dòng nào. Query thiếu `WHERE tenant_id` vẫn trả dữ liệu mọi tenant."
    - "Noisy neighbor có thật nhưng nhẹ hơn lộ dữ liệu, và `tenant_id` nên đứng đầu khoá để lọc theo tenant dùng được index."
    - "Chung bảng vẫn đổi schema bình thường, còn dễ hơn vì chỉ migrate một lần cho mọi tenant."
---

## Trả lời ngắn

Có ba mức: chung bảng có `tenant_id`, schema riêng, database riêng. Thường tenant nhỏ ở chung bảng, tenant lớn hoặc có yêu cầu pháp lý thì tách ra.

```mermaid
flowchart TD
  R["Request có tenant"] --> M["Bảng định tuyến<br/>tenant → vị trí"]
  M -->|"tenant nhỏ"| S["Chung bảng<br/>tenant_id + RLS"]
  M -->|"tenant lớn"| SC["Schema riêng"]
  M -->|"pháp lý"| D["Database riêng"]
```

**3 ý phải nói:**

1. Càng tách càng an toàn, càng đắt.
2. Chung bảng: chặn quên `WHERE` tự động.
3. Tenant lớn tách riêng.

## 1. Quên `WHERE tenant_id` là lộ dữ liệu

`SELECT * FROM invoice WHERE status = 'UNPAID'` chạy đúng cú pháp, test một tenant cũng xanh, nhưng trên bảng chung nó trả hoá đơn của mọi khách hàng. Row-Level Security (RLS) của PostgreSQL tự thêm điều kiện lọc:

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
```

Superuser và owner của bảng bỏ qua RLS, nên app phải kết nối bằng role khác. `FORCE ROW LEVEL SECURITY` áp luật cho cả owner, nhưng vẫn không chặn superuser. Hibernate có `@TenantId`, song native query không được lọc.

Đặt `tenant_id` đứng đầu khoá, `PRIMARY KEY (tenant_id, id)`, để lọc theo tenant dùng được index.

## 2. Schema riêng và database riêng tốn công vận hành

Bảng chung chứa được hàng chục nghìn tenant và migration chỉ chạy một lần. Schema riêng hợp với hàng trăm tenant, database riêng với hàng chục, vì mỗi migration phải chạy lại cho từng tenant. Bù lại, dữ liệu khó lộ chéo hơn và backup riêng một khách dễ hơn.

## 3. Bảng routing giúp chuyển tenant về sau

Nên bắt đầu bằng chung bảng. Tách khi khách cần dữ liệu nằm ở một nước nhất định, cần khoá mã hoá riêng, hoặc tải của họ làm chậm người khác. Có bảng `tenant → vị trí` từ đầu thì lúc tách không phải sửa code nghiệp vụ.

## Câu hỏi nối tiếp

- **Chuyển một tenant lớn ra DB riêng thế nào?** Copy theo `tenant_id`, bắt kịp thay đổi bằng CDC, rồi đổi bảng routing.
- **Báo cáo xuyên tenant chạy ở đâu?** Kho phân tích riêng, không quét DB vận hành.
- **Bẫy:** Dùng `SET` cấp session sau PgBouncer chế độ transaction thì tenant id có thể dính sang request khác. Dùng `SET LOCAL` trong mỗi transaction.
