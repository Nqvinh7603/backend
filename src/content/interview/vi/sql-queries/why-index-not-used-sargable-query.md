---
title: "Vì sao có index mà truy vấn vẫn Seq Scan? Seq Scan có phải luôn xấu?"
level: junior
access: pro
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
  wrong:
    - "`ORDER BY` không ép được planner. Điều kiện vẫn bọc hàm quanh cột nên không seek theo ngày được."
    - "So `=` với một ngày chỉ khớp đúng thời điểm 00:00:00, bỏ sót mọi dòng trong phần còn lại của ngày."
    - "`CAST` vẫn là một biểu thức bọc quanh cột, nên index trên `created_at` gốc vẫn không khớp."
---

## Trả lời ngắn

Hoặc điều kiện viết theo cách index không dùng được (bọc hàm quanh cột, ép kiểu ngầm, `LIKE '%abc'`), hoặc planner thấy đọc cả bảng rẻ hơn. Khi cần phần lớn bảng, Seq Scan là đúng.

```mermaid
flowchart TD
  Q["Index không được dùng"] --> C["Không dùng được"]
  Q --> P["Planner chọn bỏ"]
  C --> C1["Hàm bọc cột, ép kiểu,<br/>LIKE '%abc', sai thứ tự"]
  P --> P1["Quá nhiều dòng, bảng nhỏ,<br/>thống kê sai"]
```

**3 ý phải nói:**

1. Không bọc hàm quanh cột.
2. Kiểu tham số khớp kiểu cột.
3. Đọc nhiều thì quét là đúng.

## 1. Điều kiện sargable so sánh trực tiếp trên cột

Index trên `created_at` xếp các mốc thời gian theo thứ tự tăng dần. Trong đó không có giá trị `DATE(created_at)`, nên với điều kiện đầu tiên, database phải tính hàm cho từng dòng. Viết lại thành khoảng thì nó nhảy thẳng tới đầu ngày 1/5 và đọc tới hết ngày.

```sql
WHERE DATE(created_at) = '2024-05-01'                       -- không dùng được index
WHERE created_at >= '2024-05-01'
  AND created_at <  '2024-05-02'                            -- dùng được
```

Kiểu viết thứ hai gọi là sargable, tức là dùng được để tìm trong index.

## 2. Các cách viết làm index mất tác dụng

- `amount * 1.1 > 100`: đổi thành `amount > 100 / 1.1`.
- `lower(email) = ?`: tạo index theo biểu thức `CREATE INDEX ON users (lower(email))`.
- `phone = 0912...` khi `phone` là `varchar`: MySQL ép cả cột sang số nên bỏ index, PostgreSQL báo lỗi luôn.
- `LIKE '%abc'`: không biết ký tự đầu nên không có chỗ bắt đầu tìm.

## 3. Planner chọn Seq Scan khi phải đọc nhiều dòng

Đọc qua index, mỗi dòng có thể tốn thêm một lần nhảy tới trang dữ liệu. Khi điều kiện khớp hơn khoảng 5–10% bảng, hoặc bảng chỉ có vài trang, đọc lần lượt thường rẻ hơn. Ngưỡng này tuỳ ổ đĩa và dữ liệu.

Planner chọn sai khi nó đoán sai số dòng. Chạy `EXPLAIN ANALYZE`, thấy `rows` ước lượng lệch xa thực tế thì chạy `ANALYZE` để cập nhật thống kê.

## Câu hỏi nối tiếp

- **Ép planner dùng index được không?** Được để thử (`SET enable_seqscan = off`), nhưng vẫn phải sửa nguyên nhân gốc.
- **`CAST(created_at AS date)` có ổn không?** Không, trong PostgreSQL đó vẫn là bọc quanh cột.
- **Bẫy:** Thêm index cho báo cáo đọc 60% bảng không giúp nó nhanh hơn, mà mỗi lần ghi còn tốn thêm.
