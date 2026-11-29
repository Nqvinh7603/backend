---
order: 8
difficulty: medium
minutes: 10
access: free
kind: write
orderMatters: true
tables: [orders]
title:
  vi: Trang 2 bằng keyset pagination
  en: Page 2 with keyset pagination
prompt:
  vi: |
    Danh sách đơn sắp theo `created_at DESC, id DESC`, mỗi trang 10 đơn. Dòng cuối của trang 1 là `created_at = '2026-10-24 08:00+00'`, `id = 65`.

    Viết truy vấn trang 2 **không dùng OFFSET**: bắt đầu ngay sau dòng đó. Nhiều đơn có cùng `created_at`, nên đừng làm rơi đơn nào. **Thứ tự dòng được chấm.**

    Cột: `id`, `created_at`, `status`.
  en: |
    Orders are listed by `created_at DESC, id DESC`, 10 per page. The last row of page 1 is `created_at = '2026-10-24 08:00+00'`, `id = 65`.

    Write the page 2 query **without OFFSET**: start right after that row. Several orders share a `created_at`, so do not drop any. **Row order is graded.**

    Columns: `id`, `created_at`, `status`.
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
    So sánh hàng `(a, b) < (x, y)` nghĩa là `a < x OR (a = x AND b < y)`, khớp đúng thứ tự sắp xếp và dùng được chỉ mục `(created_at, id)`. OFFSET phải đọc rồi bỏ mọi dòng trước, càng về sau càng chậm, và lệch khi có dòng mới chèn vào.
  en: |
    The row comparison `(a, b) < (x, y)` means `a < x OR (a = x AND b < y)`, matching the sort order and an index on `(created_at, id)`. OFFSET reads and throws away every earlier row, gets slower page by page, and shifts when new rows arrive.
---
