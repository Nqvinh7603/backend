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

Ba mức cách ly tăng dần: **chung bảng có `tenant_id`**, **schema riêng**, **database riêng**. Càng cách ly càng an toàn, nhưng **vận hành càng đắt**. Thực tế thường **kết hợp**.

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

## 1. Ba mô hình khác nhau thế nào?

Giống ở chung cư: chung bảng là phòng trọ chung nhà, schema riêng là căn hộ cùng toà, database riêng là nhà riêng.

| Tiêu chí | Chung bảng | Schema riêng | DB riêng |
|---|---|---|---|
| Số tenant hợp lý | hàng chục nghìn | hàng trăm | hàng chục |
| Migration | 1 lần | N lần | N lần |
| Rủi ro lộ dữ liệu | cao | thấp | rất thấp |
| Backup một tenant | khó | được | dễ |

## 2. Chung bảng làm sao cho đúng?

Mọi tenant chỉ cách nhau một điều kiện `WHERE`; quên một lần là **lộ dữ liệu**.
- `tenant_id` **đứng đầu** primary key và index: `PRIMARY KEY (tenant_id, id)`.
- Không dựa vào việc nhớ lọc: dùng **Row-Level Security** (RLS) của PostgreSQL hoặc Hibernate `@TenantId`.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
```

Owner của bảng và superuser **bỏ qua RLS**: app dùng role khác, hoặc bật `FORCE ROW LEVEL SECURITY` (không chặn superuser).

## 3. Khi nào tách riêng?

Khách enterprise cần dữ liệu nằm ở một nước nhất định, khoá mã hoá riêng, hoặc tải lớn làm chậm người khác. Có **bảng routing tenant → vị trí** ngay từ đầu thì sau này chuyển dễ.

## Câu hỏi nối tiếp

- **Chuyển một tenant lớn ra DB riêng thế nào?** Copy theo `tenant_id` + CDC, cutover, đổi bảng routing.
- **Báo cáo xuyên tenant chạy ở đâu?** Kho phân tích riêng, không quét DB vận hành.
- **Bẫy:** Đặt tenant id bằng `SET` cấp session khi dùng PgBouncer chế độ transaction. Phải dùng `SET LOCAL` trong mỗi transaction.
