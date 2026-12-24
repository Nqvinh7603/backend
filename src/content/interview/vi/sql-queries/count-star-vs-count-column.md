---
title: "COUNT(*), COUNT(col) và COUNT(DISTINCT col) khác nhau thế nào, nhất là sau LEFT JOIN?"
level: junior
access: pro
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
  wrong:
    - "`COUNT(x)` bỏ dòng NULL nên ra 2, và `COUNT(DISTINCT x)` chỉ còn một giá trị là `1`."
    - "`COUNT(DISTINCT x)` không tính NULL là một giá trị, nên chỉ đếm được `1`."
    - "`COUNT(*)` đếm dòng chứ không nhìn giá trị, nên dòng NULL vẫn được tính: 3."
---

## Trả lời ngắn

`COUNT(*)` đếm **mọi dòng**, `COUNT(col)` chỉ đếm dòng `col` **khác NULL**, `COUNT(DISTINCT col)` đếm **số giá trị khác nhau**. Cột `x` có `1`, `NULL`, `1`:

| Biểu thức | Kết quả | Vì sao |
|---|---|---|
| `COUNT(*)` | 3 | Đếm mọi dòng |
| `COUNT(x)` | 2 | Bỏ dòng NULL |
| `COUNT(DISTINCT x)` | 1 | Chỉ một giá trị khác nhau |

**3 ý phải nói:**

1. `COUNT(1)` không nhanh hơn `COUNT(*)`.
2. Sau `LEFT JOIN`, đếm theo PK bảng phải.
3. `DISTINCT` sửa được đếm, không sửa được `SUM`.

## 1. Ba cách đếm khác nhau thế nào?

Giống điểm danh lớp: đếm số ghế có người (`COUNT(*)`), đếm số bạn có nộp bài (`COUNT(bai_nop)`), đếm số trường khác nhau các bạn đến từ (`COUNT(DISTINCT truong)`).

| Biểu thức | Đếm gì | NULL |
|---|---|---|
| `COUNT(*)` | mọi dòng | tính |
| `COUNT(col)` | dòng có giá trị | bỏ |
| `COUNT(DISTINCT col)` | giá trị khác nhau | bỏ |

## 2. Bẫy sau `LEFT JOIN` là gì?

Dòng không khớp vẫn còn, cột bảng phải là NULL.

```sql
SELECT m.id, COUNT(*) AS sai, COUNT(l.id) AS dung
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;   -- thành viên chưa mượn: sai = 1, dung = 0
```

## 3. `COUNT(*)` cả bảng lớn sao chậm?

PostgreSQL và InnoDB phải xét từng dòng có nhìn thấy được không (MVCC), không có counter sẵn. Cần số xấp xỉ thì đọc `pg_class.reltuples`.

## Câu hỏi nối tiếp

- **`SUM(col)` trên nhóm toàn NULL trả gì?** NULL, không phải 0; bọc `COALESCE(SUM(col), 0)`.
- **`DISTINCT` có cứu được `SUM` bị nhân dòng?** Không; hai đơn cùng số tiền bị gộp làm một.
- **Bẫy:** "`COUNT(1)` nhanh hơn `COUNT(*)`." Hai cách được tối ưu y hệt.
