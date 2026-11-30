---
title: "Trang danh sách tìm kiếm bằng LIKE và phân trang chạy chậm khi bảng lớn, bạn xử lý thế nào?"
level: senior
access: pro
order: 560
subtopic: query-tuning
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering]
---

## Trả lời ngắn

Ba nguồn chậm hay gặp: **`LIKE '%từ%'`** có wildcard đầu nên không dùng được B-tree index; **`OFFSET` lớn** buộc DB đọc rồi bỏ hàng trăm nghìn dòng; **`COUNT(*)`** chạy lại mỗi trang. Đo bằng `EXPLAIN ANALYZE` trước, rồi đổi cách tìm (tiền tố, trigram, full-text), dùng **keyset pagination** cho trang sâu, và bỏ hoặc ước lượng tổng số.

## 1. Tìm kiếm chậm thì đổi sang gì?

| Cách | Hợp khi |
|---|---|
| `LIKE 'abc%'` + B-tree | Tìm theo tiền tố (mã đơn, số điện thoại) |
| PostgreSQL `pg_trgm` + GIN | Chứa chuỗi con, vài triệu dòng |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Tìm theo từ, có xếp hạng |
| Elasticsearch/OpenSearch | Gõ sai, bỏ dấu, facet, quy mô lớn; dữ liệu trễ vài giây (đồng bộ qua CDC/outbox) |

Tiếng Việt: thêm cột **không dấu** (`unaccent`) để gõ "dien thoai" vẫn ra "điện thoại".

## 2. Vì sao OFFSET lớn chậm, keyset sửa thế nào?

`OFFSET 200000 LIMIT 20` phải đọc **200.020 dòng**. Keyset bắt đầu từ dòng cuối của trang trước:

```sql
SELECT id, name, created_at FROM product
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;                      -- cần index (created_at, id); trang nào cũng nhanh như nhau
```

Đổi lại không nhảy được tới trang bất kỳ. Spring Data (từ 3.1) có `ScrollPosition`/`Window` hỗ trợ sẵn.

## 3. Còn câu đếm tổng?

- Dùng **`Slice`** (chỉ biết còn trang sau hay không).
- Hiện "hơn 10.000 kết quả" thay vì số chính xác.
- Cache số đếm vài phút, hoặc lấy **ước lượng** từ thống kê của planner.

## 4. Những chỗ nhỏ khác?

- **Projection**: chỉ select cột cần.
- **Không N+1** khi map sang DTO.
- **Độ dài tối thiểu** của chuỗi tìm kiếm, ví dụ 3 ký tự.

## Tóm tắt

- Đo bằng `EXPLAIN ANALYZE` trước khi sửa.
- `LIKE '%x%'` cần trigram/full-text; tìm phức tạp thì search engine.
- Trang sâu: keyset thay OFFSET.
- Tổng số: `Slice`, ước lượng hoặc cache.

## Câu hỏi nối tiếp

- **Người dùng có thật sự lật tới trang 5.000?** Thường là bot hoặc crawler; giới hạn số trang tối đa.
- **Index trigram có giá gì?** Ghi chậm hơn và tốn dung lượng; cân nhắc với tải ghi.
- **Trình bày kết quả thế nào cho thuyết phục?** Nêu số trước/sau (ví dụ p95 từ 2,4s xuống 40ms) và xác nhận bằng plan.
- **Bẫy:** "Thêm index cho cột `name` là `LIKE '%x%'` nhanh." B-tree không giúp được khi wildcard đứng đầu.
