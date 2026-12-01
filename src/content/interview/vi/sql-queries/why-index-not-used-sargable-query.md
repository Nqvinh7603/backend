---
title: "Vì sao có index mà truy vấn vẫn Seq Scan? Seq Scan có phải luôn xấu?"
level: junior
access: free
order: 420
subtopic: indexes
tags: [index, query-optimization, explain]
posts: [explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan, bai-tap-sql-join-group-by]
related: [how-database-index-works-btree, composite-index-leftmost-prefix, planner-row-estimate-statistics]
quiz:
  question: "Có index trên `created_at`, nhưng `WHERE DATE(created_at) = '2024-05-01'` vẫn Seq Scan. Viết lại thế nào?"
  options:
    - "Giữ nguyên điều kiện, thêm `ORDER BY created_at` để ép planner"
    - "`WHERE created_at = '2024-05-01'`"
    - "`WHERE CAST(created_at AS DATE) = '2024-05-01'`"
    - "`WHERE created_at >= '2024-05-01' AND created_at < '2024-05-02'`"
  answer: 3
  why: "Bọc hàm quanh cột làm index trên cột gốc không dùng được; viết thành khoảng trên chính cột thì seek được. `CAST` cũng là bọc hàm, còn so `=` với một ngày chỉ khớp đúng thời điểm 00:00."
---

## Trả lời ngắn

Có hai nhóm lý do: index **không dùng được** (hàm bọc cột, ép kiểu ngầm, `LIKE '%abc'`, sai thứ tự cột composite), hoặc planner **chọn không dùng** (trả quá nhiều dòng, bảng nhỏ, thống kê sai). **Seq Scan không xấu** khi đọc phần lớn bảng.

```mermaid
flowchart TD
  Q["Index không được dùng"] --> C["Không dùng được"]
  Q --> P["Planner chọn bỏ"]
  C --> C1["Hàm bọc cột, ép kiểu,<br/>LIKE '%abc', sai thứ tự"]
  P --> P1["Quá nhiều dòng, bảng nhỏ,<br/>thống kê sai"]
```

**3 ý phải nói:**

1. **Không bọc hàm hay phép tính quanh cột** trong `WHERE`; **kiểu tham số phải khớp kiểu cột**.
2. Buộc phải dùng hàm: **expression index**; trường hợp đặc biệt có partial index, trigram.
3. **Seq Scan đúng** khi đọc phần lớn bảng; so `rows` ước lượng và thực tế bằng `EXPLAIN ANALYZE`.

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

## Câu hỏi nối tiếp

- **Ép planner dùng index được không?** Được để thử, nhưng sửa nguyên nhân gốc mới đúng.
- **Liệt kê nhanh các lý do?** Hàm trên cột, ép kiểu, wildcard đầu, leftmost prefix, độ chọn lọc thấp, thống kê cũ.
- **Bẫy:** "Thấy Seq Scan là thêm index." Với báo cáo đọc 60% bảng, index chỉ làm chậm hơn.
