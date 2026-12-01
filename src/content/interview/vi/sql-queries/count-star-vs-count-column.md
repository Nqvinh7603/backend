---
title: "COUNT(*), COUNT(col) và COUNT(DISTINCT col) khác nhau thế nào, nhất là sau LEFT JOIN?"
level: junior
access: free
order: 220
subtopic: joins-subqueries
tags: [aggregation, null, join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [left-join-filter-on-vs-where, sql-null-pitfalls-not-in-avg, join-fan-out-aggregation-wrong-sum]
quiz:
  question: "Cột `x` có ba dòng: `1`, `NULL`, `1`. `COUNT(*)`, `COUNT(x)`, `COUNT(DISTINCT x)` lần lượt ra bao nhiêu?"
  options:
    - "3, 3, 2"
    - "3, 2, 2"
    - "3, 2, 1"
    - "2, 2, 1"
  answer: 2
  why: "`COUNT(*)` đếm mọi dòng (3), `COUNT(x)` bỏ NULL (2), `COUNT(DISTINCT x)` đếm số giá trị khác nhau và cũng bỏ NULL (1). Hay nhầm rằng `DISTINCT` tính NULL là một giá trị."
---

## Trả lời ngắn

`COUNT(*)` đếm **mọi dòng**, `COUNT(col)` chỉ đếm dòng có `col` **khác NULL**, `COUNT(DISTINCT col)` đếm **số giá trị khác nhau** (bỏ NULL). Ví dụ cột `x` có ba dòng `1`, `NULL`, `1`:

| Biểu thức | Kết quả | Vì sao |
|---|---|---|
| `COUNT(*)` | 3 | Đếm mọi dòng |
| `COUNT(x)` | 2 | Bỏ dòng NULL |
| `COUNT(DISTINCT x)` | 1 | Chỉ một giá trị khác nhau |

**3 ý phải nói:**

1. **`COUNT(*)`** đếm dòng, **`COUNT(col)`** bỏ NULL, **`COUNT(DISTINCT col)`** đếm giá trị khác nhau; `COUNT(1)` không nhanh hơn `COUNT(*)`.
2. Sau **`LEFT JOIN`**, đếm theo **PK bảng phải** thì nhóm không khớp mới ra đúng 0.
3. **`DISTINCT`** sửa được đếm bị fan-out, **không sửa được `SUM`**.

## 1. Ba cách đếm khác nhau thế nào?

| Biểu thức | Đếm gì | NULL |
|---|---|---|
| `COUNT(*)` | Mọi dòng | Tính cả dòng toàn NULL |
| `COUNT(col)` | Dòng có giá trị | Bỏ qua |
| `COUNT(DISTINCT col)` | Giá trị khác nhau | Bỏ qua |

`COUNT(col)` hợp để đếm "có điền", ví dụ số user có số điện thoại.

## 2. Bẫy sau `LEFT JOIN` là gì?

Dòng không khớp vẫn còn, với cột bảng phải là NULL.

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.invoice_no) AS loans
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;
-- Thành viên chưa mượn: wrong = 1, loans = 0
```

Quy tắc: sau outer join, đếm theo **cột NOT NULL của bảng phải** (thường là PK của nó).

## 3. `COUNT(DISTINCT)` cứu được fan-out không?

Được **khi đếm**. Một khoá có 3 chương, mỗi chương 5 bài; join `course → chapter → lesson` ra 15 dòng:

- `COUNT(ch.id)` = 15 (sai), `COUNT(DISTINCT ch.id)` = 3 (đúng).
- `COUNT(l.id)` = 15 (đúng số bài).

Nhưng `DISTINCT` **không cứu được `SUM`**: hai đơn cùng số tiền sẽ bị gộp làm một.

## 4. Đếm nhanh hơn được không?

- `COUNT(*)` và `COUNT(1)` **như nhau** trong PostgreSQL và MySQL.
- `COUNT(*)` cả bảng lớn chậm vì **MVCC**: phải xét dòng nào nhìn thấy được, không có bộ đếm sẵn (MyISAM thì có).
- Cần số xấp xỉ: `pg_class.reltuples` hoặc `information_schema.tables.TABLE_ROWS`.

## Câu hỏi nối tiếp

- **Sao `SELECT COUNT(*) FROM orders` mất 20 giây?** MVCC buộc quét toàn bộ; dùng số ước lượng hoặc bảng đếm riêng.
- **`SUM(col)` trên nhóm toàn NULL trả gì?** NULL, không phải 0; bọc `COALESCE(SUM(col), 0)`.
- **Bẫy:** "`COUNT(1)` nhanh hơn `COUNT(*)`." Hai cách được tối ưu y hệt.

::::deep[Đếm distinct trên dữ liệu rất lớn]
`COUNT(DISTINCT)` trên tập lớn phải sort hoặc hash toàn bộ giá trị. Với hàng tỉ dòng, cân nhắc HyperLogLog (ví dụ extension `hll` của PostgreSQL hoặc `PFCOUNT` của Redis): sai số khoảng 1% với bộ nhớ vài KB.
::::
