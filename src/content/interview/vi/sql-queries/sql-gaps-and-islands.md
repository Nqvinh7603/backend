---
title: "Tìm các chuỗi ngày đăng nhập liên tiếp của mỗi user (bài gaps and islands) thế nào?"
level: senior
access: pro
order: 230
tags: [sql-interview, window-function]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-top-n-per-group]
---

## Trả lời ngắn

Mẹo là tạo một **khoá nhóm không đổi** trong một chuỗi liên tiếp: lấy **ngày trừ `ROW_NUMBER()`** theo thứ tự ngày của từng user. Ngày liên tiếp cho **cùng một hiệu**; có khoảng trống thì hiệu đổi. Rồi `GROUP BY user_id, grp` để có ngày đầu, ngày cuối và độ dài mỗi chuỗi.

## 1. Mẹo trừ số thứ tự chạy ra sao?

| Ngày | `ROW_NUMBER` | Ngày − số thứ tự |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 3 | 0 |
| 5 | 4 | 1 |
| 6 | 5 | 1 |

Hai "đảo": [1–3] dài 3 và [5–6] dài 2.

## 2. Viết SQL thế nào?

```sql
WITH d AS (SELECT DISTINCT user_id, login_at::date AS day FROM login_log),
g AS (
  SELECT user_id, day,
         day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM d
)
SELECT user_id, MIN(day) AS start_day, MAX(day) AS end_day, COUNT(*) AS streak
FROM g GROUP BY user_id, grp
HAVING COUNT(*) >= 3
ORDER BY user_id, start_day;
```

MySQL 8: dùng `DATE_SUB(day, INTERVAL rn DAY)`.

## 3. Những chỗ dễ sai?

- **Phải `DISTINCT` theo ngày trước**: đăng nhập 3 lần một ngày làm `ROW_NUMBER` tăng mà ngày không tăng, chuỗi bị cắt vụn. Hoặc dùng `DENSE_RANK`.
- **Múi giờ**: "ngày" theo giờ người dùng hay UTC? `(login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`.

## 4. Khi "liên tiếp" có luật phức tạp hơn?

Dùng **`LAG`** đánh dấu điểm bắt đầu chuỗi, rồi **cộng dồn** làm id chuỗi:

```sql
CASE WHEN day - LAG(day) OVER w > 1 THEN 1 ELSE 0 END AS flag   -- 1 = chuỗi mới
SUM(flag) OVER w                                                -- id chuỗi
```

Cách này tổng quát hơn, ví dụ gom session theo khoảng nghỉ hơn 30 phút.

## Tóm tắt

- Ngày − `ROW_NUMBER()` không đổi trong một chuỗi liên tiếp.
- `GROUP BY` theo hiệu đó để lấy đầu, cuối, độ dài.
- Khử trùng theo ngày trước, chú ý múi giờ.
- Luật phức tạp: `LAG` + cờ + `SUM` cộng dồn.

## Câu hỏi nối tiếp

- **Chuỗi hiện tại của user?** Lọc đảo có `end_day = current_date`.
- **Log rất lớn thì sao?** Tính streak tăng dần (cập nhật `current_streak` mỗi lần đăng nhập) thay vì quét cả lịch sử.
- **Bẫy:** Quên khử trùng nhiều lần đăng nhập trong ngày, làm mọi chuỗi bị cắt vụn.
