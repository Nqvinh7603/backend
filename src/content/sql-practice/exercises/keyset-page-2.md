---
order: 8
difficulty: medium
minutes: 10
access: pro
kind: write
orderMatters: true
tables: [orders]
title:
  vi: Trang 2 bằng keyset pagination
  en: Page 2 with keyset pagination
prompt:
  vi: |
    Danh sách đơn sắp theo `created_at DESC, id DESC`, 10 đơn mỗi trang. Dòng cuối của trang 1 là `created_at = '2026-10-24 08:00+00'`, `id = 65`.

    **Yêu cầu**

    Viết truy vấn trang 2 **không dùng OFFSET**: bắt đầu ngay sau dòng đó. Nhiều đơn có cùng `created_at`, đừng làm rơi đơn nào.

    **Đầu ra**

    - Cột: `id`, `created_at`, `status`.
    - Thứ tự: `created_at DESC, id DESC`, 10 dòng; thứ tự dòng được chấm.
  en: |
    Orders are listed by `created_at DESC, id DESC`, 10 per page. The last row of page 1 is `created_at = '2026-10-24 08:00+00'`, `id = 65`.

    **Task**

    Write the page 2 query **without OFFSET**: start right after that row. Several orders share a `created_at`; do not drop any.

    **Output**

    - Columns: `id`, `created_at`, `status`.
    - Order: `created_at DESC, id DESC`, 10 rows; row order is graded.
hints:
  - vi: "`WHERE created_at < '…'` làm rơi các đơn cùng giờ với dòng cuối nhưng `id` nhỏ hơn."
    en: "`WHERE created_at < '…'` drops orders at the same time as the last row with a smaller `id`."
  - vi: "So sánh theo cặp: `WHERE (created_at, id) < (timestamptz '2026-10-24 08:00+00', 65)`."
    en: "Compare as a pair: `WHERE (created_at, id) < (timestamptz '2026-10-24 08:00+00', 65)`."
solution: |
  SELECT id, created_at, status
  FROM orders
  WHERE (created_at, id) < (timestamptz '2026-10-24 08:00+00', 65)
  ORDER BY created_at DESC, id DESC
  LIMIT 10;
explain:
  vi: |
    So sánh hàng `(a, b) < (x, y)` nghĩa là `a < x OR (a = x AND b < y)`, khớp đúng thứ tự sắp xếp và dùng được index `(created_at, id)`. OFFSET phải đọc rồi bỏ mọi dòng trước, càng về sau càng chậm, và lệch khi có dòng mới chèn vào.
  en: |
    The row comparison `(a, b) < (x, y)` means `a < x OR (a = x AND b < y)`, matching the sort order and an index on `(created_at, id)`. OFFSET reads and throws away every earlier row, gets slower page by page, and shifts when new rows arrive.
mistakes:
  - sql: |
      SELECT id, created_at, status
      FROM orders
      WHERE created_at < timestamptz '2026-10-24 08:00+00'
      ORDER BY created_at DESC, id DESC
      LIMIT 10;
    why:
      vi: "Mất đơn 64 và 63, trang bắt đầu từ đơn 62. Hai đơn này cùng `created_at` với dòng cuối trang 1, nên `created_at <` đã loại luôn chúng, dù có thêm `AND` với `id` hay không."
      en: "Orders 64 and 63 are lost and the page starts at 62. They share `created_at` with the last row of page 1, so `created_at <` drops them too, with or without an extra `AND` on `id`."
  - sql: |
      SELECT id, created_at, status
      FROM orders
      WHERE (created_at, id) <= (timestamptz '2026-10-24 08:00+00', 65)
      ORDER BY created_at DESC, id DESC
      LIMIT 10;
    why:
      vi: "Đơn 65 lặp lại dù đã nằm ở trang 1, và đơn 53 bị đẩy ra ngoài. `<=` giữ luôn dòng cuối của trang 1, còn trang 2 phải bắt đầu ngay sau dòng đó."
      en: "Order 65 appears again although it was on page 1, and order 53 is pushed out. `<=` keeps the last row of page 1, while page 2 must start right after it."
  - sql: |
      SELECT id, created_at, status
      FROM orders
      WHERE (created_at, id) > (timestamptz '2026-10-24 08:00+00', 65)
      ORDER BY created_at DESC, id DESC
      LIMIT 10;
    why:
      vi: "Ra 9 đơn mới hơn đơn 65, đều đã nằm ở trang 1. Khi sắp `DESC`, các dòng tiếp theo nhỏ hơn dòng cuối trang 1: xem lại chiều so sánh ở `WHERE`."
      en: "You get the 9 orders newer than order 65, all already on page 1. With a `DESC` sort, the rows that follow are smaller than the last row of page 1: check the direction of the comparison in `WHERE`."
  - sql: |
      SELECT id, created_at, status
      FROM orders
      WHERE (created_at, id) < (timestamptz '2026-10-24 08:00+00', 65)
      ORDER BY created_at DESC
      LIMIT 10;
    why:
      vi: "Dòng cuối là đơn 51 thay vì 53, và đơn 62 nằm sau 61, 60 dù ba đơn cùng giờ. `ORDER BY` chỉ có `created_at`, nên thứ tự giữa các đơn cùng giờ không xác định."
      en: "The last row is order 51 instead of 53, and 62 comes after 61 and 60, although all three have the same time. `ORDER BY` has only `created_at`, so the order among equal times is undefined."
---
