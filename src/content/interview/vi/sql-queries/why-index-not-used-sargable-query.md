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

Hai nhóm lý do: index **không dùng được** (hàm bọc cột, ép kiểu ngầm, `LIKE '%abc'`), hoặc planner **chọn không dùng** (quá nhiều dòng, bảng nhỏ). Đọc phần lớn bảng thì **quét cả bảng là đúng**.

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

## 1. "Sargable" là gì?

**Sargable** nghĩa là điều kiện so sánh **trực tiếp trên cột**, nên dùng được index. Giống tra danh bạ theo tên: tìm "tên bắt đầu bằng An" thì nhanh, tìm "tên viết ngược bắt đầu bằng nA" thì phải đọc hết.

```sql
WHERE DATE(created_at) = '2024-05-01'                       -- không dùng được index
WHERE created_at >= '2024-05-01'
  AND created_at <  '2024-05-02'                            -- dùng được
```

## 2. Những dạng nào làm mất index?

- **Phép tính hoặc hàm trên cột**: `amount * 1.1 > 100`, `lower(email) = ?`.
- **Ép kiểu ngầm**: `phone = 0912...` khi `phone` là `varchar` (MySQL; PostgreSQL thì báo lỗi luôn).
- **Wildcard đầu**: `LIKE '%abc'`.
- Buộc phải dùng hàm: tạo **index theo biểu thức**, như `CREATE INDEX ON users (lower(email))`.

## 3. Khi nào quét cả bảng là đúng?

- Điều kiện khớp **hơn khoảng 5–10%** bảng.
- Bảng chỉ vài trang dữ liệu.

Sai khi `rows` ước lượng trong `EXPLAIN ANALYZE` **lệch xa thực tế**: chạy `ANALYZE` để cập nhật thống kê.

## Câu hỏi nối tiếp

- **Ép planner dùng index được không?** Được để thử, nhưng phải sửa nguyên nhân gốc.
- **`CAST(created_at AS date)` có ổn không?** Không, vẫn là bọc hàm quanh cột.
- **Bẫy:** "Thấy quét cả bảng là thêm index." Báo cáo đọc 60% bảng thì index chỉ làm chậm hơn.
