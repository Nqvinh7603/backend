---
title: "Viết SQL lấy mức lương cao thứ 2 (hay thứ N), tính cả đồng hạng, không có thì trả NULL?"
level: mid
access: free
order: 170
tags: [sql-interview, window-function]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, sql-top-n-per-group, sql-null-pitfalls-not-in-avg]
---

## Trả lời ngắn

Lấy các mức lương *khác nhau*, xếp giảm dần, bỏ qua N−1 mức đầu và lấy một: `SELECT DISTINCT salary ... ORDER BY salary DESC LIMIT 1 OFFSET N-1`. Bọc trong subquery vô hướng để khi không đủ N mức thì kết quả là NULL thay vì rỗng. Cách tổng quát hơn là `DENSE_RANK()`.

## Giải thích sâu

```sql
-- Cách 1: DISTINCT + OFFSET, bọc để ra NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC
        LIMIT 1 OFFSET 1) AS second_highest;

-- Cách 2: DENSE_RANK, dễ mở rộng theo phòng ban
SELECT MAX(salary) AS nth
FROM (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk
      FROM employee) t
WHERE rk = 2;

-- Cách 3: không window function
SELECT MAX(salary) FROM employee
WHERE salary < (SELECT MAX(salary) FROM employee);
```

Các bẫy mà người phỏng vấn đang chờ:

- **Đồng hạng:** lương `[100, 100, 90]` → cao thứ 2 là 90. Thiếu `DISTINCT` hoặc dùng `ROW_NUMBER`/`RANK` sẽ trả 100 (ROW_NUMBER) hoặc không có rank 2 (RANK nhảy từ 1 lên 3).
- **Không tồn tại:** chỉ một nhân viên → phải trả một dòng NULL. `MAX()` trên tập rỗng và subquery vô hướng rỗng đều cho NULL; chỉ dùng `LIMIT/OFFSET` thì trả về 0 dòng.
- **NULL trong lương:** `ORDER BY ... DESC` ở PostgreSQL đặt NULL lên đầu; thêm `WHERE salary IS NOT NULL` hoặc `NULLS LAST`.
- Cách 3 chỉ dùng được cho N = 2; với N tổng quát, dùng cách 1 hoặc 2.

Về hiệu năng, index trên `salary` giúp cách 1 và 3 chỉ đọc vài entry đầu của B-tree.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Lương cao thứ 2 của *mỗi phòng ban*?" → `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- Nói rõ cách hiểu "thứ 2" (theo giá trị hay theo người) trước khi viết là điểm cộng.
- Trong MySQL, `OFFSET` không nhận biểu thức `N-1`; tính sẵn trong function hoặc từ ứng dụng.
- **Hiểu lầm thường gặp:** `ORDER BY salary DESC LIMIT 1 OFFSET 1` là đủ — sai khi có đồng hạng và khi không có dòng thứ hai.
