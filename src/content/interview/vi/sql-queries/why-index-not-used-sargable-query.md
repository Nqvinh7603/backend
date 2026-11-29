---
title: "Vì sao có index mà truy vấn vẫn Seq Scan? Seq Scan có phải luôn xấu?"
level: junior
access: free
order: 420
subtopic: indexes
tags: [index, query-optimization, explain]
posts: [explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan, bai-tap-sql-join-group-by]
related: [how-database-index-works-btree, composite-index-leftmost-prefix, planner-row-estimate-statistics]
---

## Trả lời ngắn

Có hai nhóm lý do. Hoặc index **không dùng được** (hàm hay phép tính bọc cột, ép kiểu ngầm, `LIKE '%abc'`, sai thứ tự cột composite). Hoặc planner **chọn không dùng** vì điều kiện trả quá nhiều dòng, bảng quá nhỏ, hay thống kê sai. **Seq Scan không xấu** khi đọc phần lớn bảng.

## 1. "Sargable" là gì?

**Sargable** (dùng được index để tìm) nghĩa là điều kiện so sánh **trực tiếp trên cột**, không bọc gì.

```sql
WHERE DATE(created_at) = CURDATE()                          -- không dùng được index
WHERE created_at >= CURDATE()
  AND created_at <  CURDATE() + INTERVAL 1 DAY              -- dùng được
```

## 2. Những dạng nào làm mất index?

- **Phép tính trên cột**: `WHERE amount * 1.1 > 100`.
- **Hàm trên cột**: `WHERE lower(email) = ?`.
- **Ép kiểu ngầm**: `WHERE phone = 0912...` khi `phone` là `varchar`.
- **`OR` sang cột không có index**: `WHERE a = ? OR b = ?`.
- **Wildcard đầu**: `LIKE '%abc'`.

## 3. Buộc phải dùng hàm thì sao?

| Index | Ví dụ | Dùng khi |
|---|---|---|
| Expression index | `CREATE INDEX ON users (lower(email))` | Luôn truy vấn qua hàm |
| Partial index | `CREATE INDEX ON orders (created_at) WHERE status = 'PENDING'` | Chỉ hỏi một phần nhỏ dữ liệu; nhỏ, rẻ khi ghi |
| GIN + `pg_trgm` | `LIKE '%abc%'` | Tìm chuỗi con |

PostgreSQL: `LIKE 'abc%'` dùng B-tree **chỉ khi** collation là `C` hoặc index tạo với `text_pattern_ops`.

## 4. Khi nào Seq Scan là đúng?

- Điều kiện khớp **hơn khoảng 5–10%** bảng.
- Bảng chỉ vài page.
- Cần mọi cột của nhiều dòng.

Sai khi `rows` ước lượng **lệch xa thực tế**: chạy `ANALYZE`, xem lại thống kê.

## Tóm tắt

- Không bọc hàm hay phép tính quanh cột trong `WHERE`.
- Kiểu tham số phải khớp kiểu cột.
- Expression index, partial index, trigram cho trường hợp đặc biệt.
- Seq Scan đúng khi đọc phần lớn bảng.
- So `rows` ước lượng và thực tế bằng `EXPLAIN ANALYZE`.

## Câu hỏi nối tiếp

- **Ép planner dùng index được không?** Được để thử, nhưng sửa nguyên nhân gốc mới đúng.
- **Liệt kê nhanh các lý do?** Hàm trên cột, ép kiểu, wildcard đầu, leftmost prefix, độ chọn lọc thấp, thống kê cũ.
- **Bẫy:** "Thấy Seq Scan là thêm index." Với báo cáo đọc 60% bảng, index chỉ làm chậm hơn.
