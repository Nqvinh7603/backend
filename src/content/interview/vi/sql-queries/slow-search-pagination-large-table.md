---
title: "Trang danh sách tìm kiếm bằng LIKE và phân trang chạy chậm khi bảng lớn, bạn xử lý thế nào?"
level: senior
access: pro
order: 560
subtopic: query-tuning
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering, offset-vs-keyset-pagination]
quiz:
  question: "PostgreSQL: `WHERE name LIKE '%phone%'` vẫn quét cả bảng dù có B-tree trên `name`. Cách sửa hợp lý là gì?"
  options:
    - "Thêm một B-tree thứ hai trên `lower(name)`"
    - "Đổi thành `LIKE 'phone%'`, kết quả vẫn y như cũ"
    - "Tăng `work_mem` để quét cả bảng nhanh hơn"
    - "Index trigram (`pg_trgm`) dạng GIN, hoặc full-text search"
  answer: 3
  why: "B-tree chỉ tìm theo tiền tố, nên `%` ở đầu làm nó vô dụng; trigram GIN tìm được chuỗi con. `LIKE 'phone%'` nhanh nhưng đổi ý nghĩa: bỏ sót tên có `phone` ở giữa."
---

## Trả lời ngắn

Ba nguồn chậm hay gặp: **`LIKE '%từ%'`** không dùng được B-tree, **`OFFSET` lớn** đọc rồi bỏ hàng trăm nghìn dòng, **`COUNT(*)`** chạy lại mỗi trang. Đo bằng `EXPLAIN ANALYZE` trước, rồi sửa từng nguồn.

```mermaid
flowchart TD
  S["Trang tìm kiếm chậm"] --> L["LIKE '%từ%'<br/>→ trigram, full-text"]
  S --> O["OFFSET lớn<br/>→ keyset pagination"]
  S --> C["COUNT(*) mỗi trang<br/>→ bỏ, ước lượng, cache"]
```

**3 ý phải nói:**

1. **Đo bằng `EXPLAIN ANALYZE`** trước khi sửa.
2. **`LIKE '%x%'`** cần **trigram/full-text** (tìm phức tạp thì search engine); trang sâu dùng **keyset thay OFFSET**.
3. Tổng số: dùng **`Slice`**, ước lượng hoặc cache thay vì `COUNT(*)` mỗi trang.

## 1. Tìm kiếm chậm thì đổi sang gì?

| Cách | Hợp khi |
|---|---|
| `LIKE 'abc%'` + B-tree | Tìm theo tiền tố (mã đơn, số điện thoại) |
| PostgreSQL `pg_trgm` + GIN | Chứa chuỗi con, vài triệu dòng |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Tìm theo từ, có xếp hạng |
| Elasticsearch/OpenSearch | Gõ sai, bỏ dấu, facet, quy mô lớn; dữ liệu trễ vài giây (đồng bộ qua CDC/outbox) |

Tiếng Việt: thêm cột **không dấu** (`unaccent`) để gõ "dien thoai" vẫn ra "điện thoại".

## 2. Vì sao OFFSET lớn chậm, keyset sửa thế nào?

`OFFSET 200000 LIMIT 20` phải đọc rồi bỏ **200.020 dòng**. Keyset lọc `WHERE (created_at, id) < (:last...)` theo dòng cuối trang trước nên trang nào cũng nhanh như nhau, đổi lại không nhảy được tới trang bất kỳ. Chi tiết ở câu [OFFSET lớn chậm và thay bằng gì](/interview/sql-queries/offset-vs-keyset-pagination/).

## 3. Còn câu đếm tổng?

- Dùng **`Slice`** (chỉ biết còn trang sau hay không).
- Hiện "hơn 10.000 kết quả" thay vì số chính xác.
- Cache số đếm vài phút, hoặc lấy **ước lượng** từ thống kê của planner.

## 4. Những chỗ nhỏ khác?

- **Projection**: chỉ select cột cần.
- **Không N+1** khi map sang DTO.
- **Độ dài tối thiểu** của chuỗi tìm kiếm, ví dụ 3 ký tự.

## Câu hỏi nối tiếp

- **Người dùng có thật sự lật tới trang 5.000?** Thường là bot hoặc crawler; giới hạn số trang tối đa.
- **Index trigram có giá gì?** Ghi chậm hơn và tốn dung lượng; cân nhắc với tải ghi.
- **Trình bày kết quả thế nào cho thuyết phục?** Nêu số trước/sau (ví dụ p95 từ 2,4s xuống 40ms) và xác nhận bằng plan.
- **Bẫy:** "Thêm index cho cột `name` là `LIKE '%x%'` nhanh." B-tree không giúp được khi wildcard đứng đầu.
