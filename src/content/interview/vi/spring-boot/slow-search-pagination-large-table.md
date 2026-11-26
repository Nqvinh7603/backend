---
title: "Trang danh sách tìm kiếm bằng LIKE và phân trang chạy chậm khi bảng lớn, bạn xử lý thế nào?"
level: senior
access: pro
order: 280
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering]
---

## Trả lời ngắn

Có ba nguồn chậm thường gặp: `LIKE '%từ%'` có wildcard đầu không dùng được B-tree index nên quét toàn bảng; `OFFSET` lớn buộc DB đọc rồi bỏ đi hàng trăm nghìn dòng; và câu `COUNT(*)` chạy lại mỗi trang. Xử lý: đo bằng `EXPLAIN ANALYZE` trước, rồi đổi sang tìm theo tiền tố hoặc full-text/trigram index, dùng keyset pagination cho trang sâu, và bỏ hoặc ước lượng tổng số. Khi yêu cầu tìm kiếm phức tạp (gõ sai, xếp hạng, tiếng Việt không dấu) thì đưa sang Elasticsearch/OpenSearch.

## Giải thích sâu

**Tìm kiếm:**

| Cách | Hợp khi |
|---|---|
| `LIKE 'abc%'` + B-tree index | Tìm theo tiền tố (mã đơn, SĐT) |
| PostgreSQL `pg_trgm` + GIN index | Chứa chuỗi con, vài triệu dòng |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Tìm theo từ, có xếp hạng |
| Elasticsearch | Fuzzy, bỏ dấu, facet, quy mô lớn; chấp nhận dữ liệu trễ vài giây (đồng bộ qua CDC/outbox) |

Tiếng Việt: chuẩn hoá thành cột không dấu (`unaccent`) để người dùng gõ "dien thoai" vẫn tìm được.

**Phân trang:** `OFFSET 200000 LIMIT 20` phải đọc 200.020 dòng. Keyset dùng vị trí của dòng cuối trang trước:

```sql
SELECT id, name, created_at FROM product
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;   -- cần index (created_at, id)
```

Chi phí gần như hằng số cho mọi trang, đổi lại không nhảy được tới trang bất kỳ; Spring Data 3.1+ có `ScrollPosition`/`Window` hỗ trợ sẵn.

**Đếm:** dùng `Slice`, hiển thị "hơn 10.000 kết quả", cache số đếm vài phút, hoặc dùng ước lượng từ thống kê của planner.

Ngoài ra: chỉ select cột cần (projection), tránh N+1 khi map DTO, và đặt giới hạn độ dài chuỗi tìm kiếm tối thiểu (ví dụ 3 ký tự).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: người dùng thật sự có lật tới trang 5.000 không? Thường là bot hoặc crawler; giới hạn số trang tối đa.
- Ý ghi điểm Senior: nêu số liệu trước/sau (ví dụ p95 từ 2,4s xuống 40ms) và xác nhận bằng plan.
- Index trigram làm chậm ghi và tốn dung lượng; cân nhắc với tải ghi.
- **Hiểu lầm thường gặp:** "thêm index cho cột name là `LIKE '%x%'` nhanh". B-tree không giúp được khi wildcard đứng đầu.
