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

`COUNT(*)` đếm mọi dòng, `COUNT(col)` chỉ đếm dòng có `col` khác NULL, `COUNT(DISTINCT col)` đếm số giá trị khác nhau. Cột `x` có `1`, `NULL`, `1`:

| Biểu thức | Kết quả | Vì sao |
|---|---|---|
| `COUNT(*)` | 3 | Đếm mọi dòng |
| `COUNT(x)` | 2 | Bỏ dòng NULL |
| `COUNT(DISTINCT x)` | 1 | Chỉ một giá trị khác nhau |

**3 ý phải nói:**

1. `COUNT(1)` không nhanh hơn `COUNT(*)`.
2. Sau `LEFT JOIN`, đếm theo PK bảng phải.
3. `DISTINCT` sửa được đếm, không sửa được `SUM`.

## 1. `COUNT(*)` sau `LEFT JOIN` ra 1 cho người chưa mượn sách

Thư viện cần báo cáo số lượt mượn của từng thành viên, kể cả người chưa mượn:

```sql
SELECT m.id, COUNT(*) AS sai, COUNT(l.id) AS dung
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;   -- thành viên chưa mượn: sai = 1, dung = 0
```

`LEFT JOIN` vẫn giữ một dòng cho người chưa mượn, với mọi cột của `loan` là NULL. `COUNT(*)` đếm dòng đó. `COUNT(l.id)` bỏ qua, vì khoá chính chỉ NULL khi không có dòng khớp.

## 2. `COUNT(DISTINCT)` đếm giá trị, `SUM(DISTINCT)` làm mất tiền

Một người mượn 3 lần nhưng chỉ 2 cuốn khác nhau thì `COUNT(l.id)` ra 3, `COUNT(DISTINCT l.book_id)` ra 2. Cả hai đều bỏ NULL.

Đừng đem cách này sang `SUM`. Hai đơn cùng 100.000 đồng mà viết `SUM(DISTINCT amount)` thì ra 100.000, thiếu mất một đơn. Khi join làm nhân dòng, hãy tính tổng trong subquery trước rồi mới join.

## 3. `COUNT(*)` trên bảng lớn phải quét vì MVCC

Hai transaction chạy cùng lúc có thể thấy số dòng khác nhau, nên PostgreSQL và InnoDB không giữ sẵn một con số chung. Chúng phải quét bảng hoặc index và xét dòng nào nhìn thấy được. Nếu chỉ cần số xấp xỉ trong PostgreSQL, đọc `pg_class.reltuples`, cập nhật mỗi lần `VACUUM` hoặc `ANALYZE`.

## Câu hỏi nối tiếp

- **`SUM(col)` trên nhóm toàn NULL trả gì?** NULL. Muốn ra 0 thì viết `COALESCE(SUM(col), 0)`.
- **`COUNT(x)` khi `x` là `NOT NULL` thì sao?** Ra cùng kết quả với `COUNT(*)`, vì không có dòng nào bị bỏ.
- **Bẫy:** Sửa `COUNT(*)` thành `COUNT(1)` để tăng tốc là vô ích. Số 1 không bao giờ NULL nên database vẫn đếm đủ mọi dòng.
