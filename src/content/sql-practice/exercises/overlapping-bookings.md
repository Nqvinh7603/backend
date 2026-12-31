---
order: 32
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [bookings]
title:
  vi: "Phòng họp bị đặt trùng giờ"
  en: "Meeting rooms booked twice at once"
prompt:
  vi: |
    Phần mềm đặt phòng họp quên kiểm tra trùng giờ, nên có lúc hai nhóm cùng đến một phòng.

    **Yêu cầu**

    Tìm mọi cặp lịch đặt **cùng phòng** bị chồng giờ lên nhau. Lịch sau bắt đầu đúng lúc lịch trước kết thúc thì không tính là trùng. Mỗi cặp chỉ ra một lần.

    **Đầu ra**

    - Cột: `room`, `first_id`, `second_id` (`first_id` là id nhỏ hơn).
  en: |
    The booking tool forgot to check for clashes, so two groups sometimes arrive at the same room.

    **Task**

    Find every pair of bookings in the **same room** whose times overlap. A booking that starts exactly when another ends does not overlap. List each pair once.

    **Output**

    - Columns: `room`, `first_id`, `second_id` (`first_id` is the smaller id).
hints:
  - vi: "Ghép bảng với chính nó theo `room`, và giữ `a.id < b.id` để mỗi cặp chỉ hiện một lần."
    en: "Join the table to itself on `room`, and keep `a.id < b.id` so each pair appears once."
  - vi: "Hai khoảng giờ chồng nhau khi cái này bắt đầu trước lúc cái kia kết thúc, và ngược lại."
    en: "Two periods overlap when each one starts before the other one ends."
solution: |
  SELECT a.room, a.id AS first_id, b.id AS second_id
  FROM bookings a
  JOIN bookings b
    ON b.room = a.room
   AND a.id < b.id
   AND a.starts_at < b.ends_at
   AND b.starts_at < a.ends_at;
explain:
  vi: |
    Công thức `a.start < b.end AND b.start < a.end` đúng cho mọi kiểu chồng: chồng một phần, nằm trọn bên trong, hay trùng khít. Để database tự chặn, PostgreSQL có exclusion constraint: `EXCLUDE USING gist (room WITH =, tstzrange(starts_at, ends_at) WITH &&)`, cần extension `btree_gist`.
  en: |
    `a.start < b.end AND b.start < a.end` covers every kind of overlap: partial, one inside the other, or identical. To let the database refuse clashes, PostgreSQL has exclusion constraints: `EXCLUDE USING gist (room WITH =, tstzrange(starts_at, ends_at) WITH &&)`, which needs the `btree_gist` extension.
mistakes:
  - sql: |
      SELECT a.room, a.id AS first_id, b.id AS second_id
      FROM bookings a
      JOIN bookings b
        ON b.room = a.room
       AND a.id < b.id
       AND a.starts_at <= b.ends_at
       AND b.starts_at <= a.ends_at;
    why:
      vi: "Thừa các cặp nối tiếp nhau như 1 và 2: lịch 1 kết thúc lúc 03:00, lịch 2 bắt đầu lúc 03:00. Dùng `<` thay cho `<=`."
      en: "Back-to-back pairs such as 1 and 2 are extra: booking 1 ends at 03:00 and booking 2 starts at 03:00. Use `<` instead of `<=`."
  - sql: |
      SELECT a.room, a.id AS first_id, b.id AS second_id
      FROM bookings a
      JOIN bookings b
        ON b.room = a.room
       AND a.id <> b.id
       AND a.starts_at < b.ends_at
       AND b.starts_at < a.ends_at;
    why:
      vi: "Ra 6 dòng thay vì 3: cặp 2 và 4 hiện thêm một lần nữa thành 4 và 2. `a.id < b.id` giữ lại một chiều."
      en: "6 rows instead of 3: the pair 2 and 4 appears again as 4 and 2. `a.id < b.id` keeps one direction."
  - sql: |
      SELECT a.room, a.id AS first_id, b.id AS second_id
      FROM bookings a
      JOIN bookings b
        ON b.room = a.room
       AND a.id < b.id
       AND b.starts_at > a.starts_at
       AND b.starts_at < a.ends_at;
    why:
      vi: "Thiếu cặp 11 và 13, hai lịch trùng khít từ 07:00 tới 08:00. Điều kiện này chỉ thấy lịch bắt đầu ở giữa lịch kia."
      en: "The pair 11 and 13 is missing: both run from 07:00 to 08:00. This condition only sees a booking that starts in the middle of another."
  - sql: |
      SELECT a.room, a.id AS first_id, b.id AS second_id
      FROM bookings a
      JOIN bookings b
        ON a.id < b.id
       AND a.starts_at < b.ends_at
       AND b.starts_at < a.ends_at;
    why:
      vi: "Ra 13 cặp thay vì 3, phần lớn là hai phòng khác nhau. Thiếu điều kiện cùng `room`."
      en: "13 pairs instead of 3, most of them in different rooms. The condition on `room` is missing."
---
