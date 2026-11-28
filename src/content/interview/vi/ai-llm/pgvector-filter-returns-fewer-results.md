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

Index gần đúng như **HNSW lấy `hnsw.ef_search` ứng viên gần nhất trên toàn bảng** (mặc định **40**), **rồi** PostgreSQL mới áp `WHERE`. Tenant chiếm 1% dữ liệu hiếm khi có dòng nào trong 40 ứng viên đó. Sửa nhanh: **`SET hnsw.iterative_scan = relaxed_order`** (pgvector **0.8.0+**); sửa gốc: **partial index hoặc partition** cho tenant lớn và **quét chính xác sau lọc B-tree** cho tenant nhỏ.

## 1. Vì sao thiếu kết quả?

- Lọc diễn ra **sau** khi index đã chọn ứng viên.
- README pgvector: `ef_search = 40` và điều kiện khớp **10%** số dòng → trung bình chỉ còn **~4 kết quả**.
- `EXPLAIN` vẫn báo `Index Scan using ..._embedding_idx`: nhìn kế hoạch thấy "đúng" mà kết quả thiếu.

## 2. Ba cách sửa?

| Cách | Khi nào |
|---|---|
| `SET hnsw.iterative_scan = relaxed_order` | Bật mặc định; quét thêm tới `hnsw.max_scan_tuples` (mặc định 20.000). Thứ tự có thể lệch nhẹ; cần chính xác thì `strict_order` hoặc bọc subquery `ORDER BY` lại |
| Partial index hoặc partition theo tenant | Vài tenant lớn, lọc chặt |
| Bỏ index vector, lọc B-tree rồi quét chính xác | Tenant nhỏ: vài chục nghìn vector quét trong vài chục ms |

Tăng `hnsw.ef_search` cũng giúp nhưng làm **mọi truy vấn chậm hơn**, kể cả tenant lớn.

## 3. Kiểm tra gì trước khi chọn?

- Đếm số vector **sau khi lọc** theo từng tenant: con số quyết định có cần index không.
- **Toán tử khớp ops class**: index `vector_cosine_ops` chỉ phục vụ `<=>`; viết `<->` là planner quét cả bảng.
- Metric **"tỉ lệ truy vấn trả < k kết quả"** theo tenant để thấy lỗi trên dashboard thay vì qua khiếu nại.

## Tóm tắt

- HNSW lấy ef_search ứng viên rồi mới lọc: lọc chặt thì thiếu kết quả.
- Nhanh: iterative scan (0.8.0+).
- Gốc: partial index/partition cho tenant lớn, quét chính xác cho tenant nhỏ.
- Toán tử phải khớp ops class.

## Câu hỏi nối tiếp

- **IVFFlat có bị không?** Có, cũng lọc sau quét; `ivfflat.iterative_scan` chỉ có `relaxed_order`.
- **Giới hạn số chiều?** HNSW tối đa **2.000 chiều** với `vector`, **4.000** với `halfvec`.
- **Bẫy:** "Thấy `Index Scan` trong `EXPLAIN` là yên tâm." Index được dùng chính là nguyên nhân thiếu kết quả.

::::deep[Bọc subquery để giữ thứ tự chính xác với relaxed_order]
```sql
SET hnsw.iterative_scan = relaxed_order;
SELECT * FROM (
  SELECT id, content, embedding <=> :v AS d
  FROM chunk WHERE tenant_id = :t
  ORDER BY embedding <=> :v LIMIT 40
) s ORDER BY d LIMIT 10;
```
`relaxed_order` có thể trả các dòng hơi lệch thứ tự vì quét thêm theo đợt; subquery lấy dư rồi sắp lại theo khoảng cách đã tính, cho kết quả đúng thứ tự mà vẫn nhanh hơn `strict_order`.
::::
