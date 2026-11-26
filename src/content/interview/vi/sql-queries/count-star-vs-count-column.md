---
title: "COUNT(*), COUNT(col) và COUNT(DISTINCT col) khác nhau thế nào, nhất là sau LEFT JOIN?"
level: mid
access: free
order: 130
tags: [aggregation, null, join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [left-join-filter-on-vs-where, sql-null-pitfalls-not-in-avg, join-fan-out-aggregation-wrong-sum]
---

## Trả lời ngắn

`COUNT(*)` đếm mọi dòng, kể cả dòng toàn NULL. `COUNT(col)` chỉ đếm dòng có `col` khác NULL. `COUNT(DISTINCT col)` đếm số giá trị khác nhau, khác NULL. Sau `LEFT JOIN`, dòng không khớp vẫn tồn tại với cột bên phải NULL, nên `COUNT(*)` ra 1 còn `COUNT(right.id)` ra đúng 0.

## Giải thích sâu

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.invoice_no) AS loans
FROM member m
LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;
```

Thành viên chưa mượn lần nào: `wrong = 1`, `loans = 0`. Quy tắc: sau outer join, đếm theo **cột NOT NULL của bảng phải** (thường là PK của nó).

`COUNT(DISTINCT ...)` cứu được fan-out khi đếm: một khoá có 3 chương, mỗi chương 5 bài. Join `course → chapter → lesson` cho 15 dòng; `COUNT(ch.id)` ra 15 (sai), `COUNT(DISTINCT ch.id)` ra 3, `COUNT(l.id)` ra 15 (đúng số bài). Nhưng `DISTINCT` không cứu được `SUM` — hai đơn cùng số tiền sẽ bị gộp.

**Hiệu năng:**

- `COUNT(*)` và `COUNT(1)` như nhau trong PostgreSQL và MySQL; không có "mẹo" nào nhanh hơn.
- `COUNT(*)` toàn bảng lớn chậm vì MVCC: PostgreSQL và InnoDB phải xác định dòng nào visible với transaction, không có bộ đếm sẵn (MyISAM thì có). Cần con số xấp xỉ thì dùng `pg_class.reltuples` hoặc `information_schema.tables.TABLE_ROWS`.
- `COUNT(DISTINCT)` trên tập lớn tốn sort/hash; với hàng tỉ dòng, cân nhắc HyperLogLog.

Tương tự, `SUM(col)` trên nhóm toàn NULL trả về NULL chứ không phải 0 — bọc `COALESCE(SUM(col), 0)`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Sao `SELECT COUNT(*) FROM orders` mất 20 giây?" → MVCC, quét toàn bộ; dùng ước lượng hoặc bảng đếm.
- Nêu được ví dụ fan-out chương/bài là ghi điểm.
- `COUNT(col)` hữu ích để đếm "có điền" (ví dụ số user có số điện thoại).
- **Hiểu lầm thường gặp:** `COUNT(1)` nhanh hơn `COUNT(*)` — hai cách được tối ưu y hệt.
