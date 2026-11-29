---
order: 19
difficulty: medium
minutes: 8
access: pro
kind: fix
orderMatters: true
tables: [orders]
title:
  vi: "Sửa SQL của AI: trang 3 lấy nhầm dòng"
  en: "Fix the AI's SQL: page 3 shows the wrong rows"
prompt:
  vi: |
    Màn danh sách đơn sắp theo mới nhất trước, 10 đơn mỗi trang, trang đánh số từ 1. AI viết truy vấn cho **trang 3** nhưng nó trả về sai dòng, và thứ tự các đơn cùng giờ thay đổi giữa các lần chạy. Sửa để trang 3 đúng và ổn định (đơn cùng giờ: `id` lớn hơn trước). **Thứ tự dòng được chấm.**

    Cột: `id`, `created_at`, `status`.
  en: |
    The order list shows newest first, 10 per page, pages numbered from 1. The AI wrote the query for **page 3** but it returns the wrong rows, and orders that share a timestamp come back in a different order between runs. Make page 3 correct and stable (same timestamp: larger `id` first). **Row order is graded.**

    Columns: `id`, `created_at`, `status`.
hints:
  - vi: "Trang n bắt đầu sau `(n - 1) * 10` dòng, không phải `n * 10`."
    en: "Page n starts after `(n - 1) * 10` rows, not `n * 10`."
  - vi: "`ORDER BY created_at DESC` một mình không xác định thứ tự các dòng cùng giờ: thêm `id DESC` làm khoá phụ."
    en: "`ORDER BY created_at DESC` alone leaves ties undefined: add `id DESC` as a tie-breaker."
buggy: |
  -- AI: "orders, page 3, newest first"
  SELECT id, created_at, status
  FROM orders
  ORDER BY created_at DESC
  LIMIT 10 OFFSET 30;
solution: |
  SELECT id, created_at, status
  FROM orders
  ORDER BY created_at DESC, id DESC
  LIMIT 10 OFFSET 20;
explain:
  vi: |
    Hai lỗi: lệch một trang (`OFFSET n * size`), và sắp theo khoá không duy nhất nên một đơn có thể hiện ở cả trang 2 và 3 hoặc không trang nào. Với bảng lớn, chuyển sang keyset (`WHERE (created_at, id) < (…)`) như bài "Trang 2 bằng keyset pagination".
  en: |
    Two bugs: off by one page (`OFFSET n * size`), and sorting by a non-unique key, so an order can show up on both pages 2 and 3 or on neither. For big tables switch to keyset (`WHERE (created_at, id) < (…)`), as in "Page 2 with keyset pagination".
---
