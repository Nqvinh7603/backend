---
title: "Thêm `WHERE tenant_id = ?` vào truy vấn pgvector thì tenant nhỏ nhận ít hơn k kết quả, có khi 0. Vì sao và sửa thế nào?"
level: senior
access: pro
order: 210
tags: [pgvector, hnsw, iterative-scan, recall]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, what-is-rag-and-when-pgvector-is-enough, hybrid-search-and-reciprocal-rank-fusion]
---

## Trả lời ngắn

Index gần đúng như HNSW lấy `hnsw.ef_search` ứng viên gần nhất trên toàn bảng (mặc định 40), rồi PostgreSQL mới áp `WHERE`. Tenant chiếm 1% dữ liệu hiếm khi có dòng nào trong 40 ứng viên đó. Sửa nhanh bằng `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8.0 trở lên); sửa gốc bằng partial index hoặc partition cho tenant lớn và quét chính xác sau lọc B-tree cho tenant nhỏ.

## Giải thích sâu

### Lọc sau index

README của pgvector nêu ví dụ: với `ef_search = 40` và điều kiện khớp 10% số dòng, trung bình chỉ còn khoảng 4 kết quả. `EXPLAIN` vẫn báo `Index Scan using ..._embedding_idx`, nên nhìn kế hoạch thấy "đúng" mà kết quả thiếu.

### Ba cách sửa

| Cách | Khi nào |
| --- | --- |
| `SET hnsw.iterative_scan = relaxed_order` | bật mặc định; quét thêm tới `hnsw.max_scan_tuples` (mặc định 20.000). Thứ tự có thể lệch nhẹ; cần chính xác thì `strict_order` hoặc bọc subquery `ORDER BY` lại |
| Partial index hoặc partition theo tenant | vài tenant lớn, lọc chặt |
| Không dùng index vector, lọc B-tree rồi quét chính xác | tenant nhỏ: vài chục nghìn vector quét trong vài chục ms |

Tăng `hnsw.ef_search` cũng giúp nhưng làm mọi truy vấn chậm hơn, kể cả của tenant lớn.

### Kiểm tra trước khi chọn

- Đếm số vector **sau khi lọc** theo từng tenant; đó là con số quyết định có cần index hay không.
- Toán tử phải khớp ops class: index `vector_cosine_ops` chỉ phục vụ `<=>`; viết `<->` là planner quét cả bảng.
- Thêm metric "tỉ lệ truy vấn trả < k kết quả" theo tenant để thấy lỗi này trên dashboard thay vì qua khiếu nại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc giới hạn chiều: index HNSW tối đa 2.000 chiều với `vector`, 4.000 với `halfvec`.
- Nối tiếp: "IVFFlat có bị không?" → Có, cũng lọc sau quét; `ivfflat.iterative_scan` chỉ có `relaxed_order`.
- **Hiểu lầm thường gặp:** thấy `Index Scan` trong `EXPLAIN` là yên tâm. Index được dùng chính là nguyên nhân thiếu kết quả.
