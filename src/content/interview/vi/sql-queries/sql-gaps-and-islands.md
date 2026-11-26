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

Mẹo là tạo một "khoá nhóm" không đổi trong một chuỗi liên tiếp: lấy ngày trừ đi `ROW_NUMBER()` theo thứ tự ngày của từng user. Các ngày liên tiếp cho cùng một hiệu, khi có khoảng trống thì hiệu thay đổi. Sau đó `GROUP BY user_id, grp` để có ngày bắt đầu, kết thúc và độ dài mỗi chuỗi.

## Giải thích sâu

```sql
WITH d AS (                       -- mỗi user mỗi ngày một dòng
  SELECT DISTINCT user_id, login_at::date AS day FROM login_log
),
g AS (
  SELECT user_id, day,
         day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM d
)
SELECT user_id, MIN(day) AS start_day, MAX(day) AS end_day, COUNT(*) AS streak
FROM g
GROUP BY user_id, grp
HAVING COUNT(*) >= 3
ORDER BY user_id, start_day;
```

Ví dụ ngày 1, 2, 3, 5, 6 có số thứ tự 1..5 → hiệu 0, 0, 0, 1, 1 → hai đảo: [1–3] dài 3 và [5–6] dài 2.

Điểm then chốt:

- **Phải `DISTINCT` theo ngày trước**: một user đăng nhập 3 lần trong ngày sẽ làm `ROW_NUMBER` tăng mà ngày không tăng, phá vỡ chuỗi. Hoặc dùng `DENSE_RANK` thay `ROW_NUMBER`.
- **Múi giờ:** "ngày" theo giờ người dùng hay UTC? `(login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`.
- Cách thay thế: `LAG(day)` để đánh dấu điểm bắt đầu chuỗi (`day - prev_day > 1`), rồi `SUM(flag) OVER (...)` làm id chuỗi — tổng quát hơn khi "liên tiếp" có quy tắc phức tạp (khoảng cách tối đa 30 phút cho session).
- MySQL 8: dùng `DATE_SUB(day, INTERVAL rn DAY)`.

Với log lớn, tính streak tăng dần (cập nhật `current_streak` mỗi lần đăng nhập) thay vì quét toàn bộ lịch sử.

## Mẹo trả lời / Câu hỏi nối tiếp

- Giải thích bằng ví dụ số cụ thể giúp người phỏng vấn theo kịp.
- Biến thể: gom session theo khoảng nghỉ > 30 phút, tìm khoảng thời gian thiết bị offline.
- Hỏi tiếp: "Chuỗi dài nhất hiện tại?" → lọc đảo có `end_day = current_date`.
- **Hiểu lầm thường gặp:** quên khử trùng nhiều lần đăng nhập trong ngày, làm mọi chuỗi bị cắt vụn.
