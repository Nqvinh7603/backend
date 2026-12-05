---
order: 14
difficulty: hard
minutes: 14
access: pro_only
kind: write
orderMatters: true
tables: [orders]
title:
  vi: Tìm khoảng hở trong id đơn hàng
  en: Find the gaps in order ids
prompt:
  vi: |
    Một số đơn đã bị xoá cứng nên dãy `orders.id` có khoảng hở.

    **Yêu cầu**

    Liệt kê từng khoảng hở: id đầu và id cuối bị thiếu (một id thiếu lẻ thì đầu = cuối).

    **Đầu ra**

    - Cột: `gap_start`, `gap_end`.
    - Thứ tự: `gap_start` tăng dần; thứ tự dòng được chấm.
  en: |
    Some orders were hard-deleted, so `orders.id` has gaps.

    **Task**

    List each gap: the first and last missing id (a single missing id has start = end).

    **Output**

    - Columns: `gap_start`, `gap_end`.
    - Order: `gap_start` ascending; row order is graded.
hints:
  - vi: "`LEAD(id) OVER (ORDER BY id)` cho id kế tiếp đang có."
    en: "`LEAD(id) OVER (ORDER BY id)` gives the next existing id."
  - vi: "Có khoảng hở khi `next_id - id > 1`; khoảng hở là `id + 1` tới `next_id - 1`."
    en: "There is a gap when `next_id - id > 1`; it runs from `id + 1` to `next_id - 1`."
solution: |
  SELECT id + 1 AS gap_start, next_id - 1 AS gap_end
  FROM (SELECT id, LEAD(id) OVER (ORDER BY id) AS next_id FROM orders) s
  WHERE next_id - id > 1
  ORDER BY gap_start;
explain:
  vi: |
    Cách khác là `generate_series(min, max)` rồi anti-join với `orders`, nhưng nó sinh mọi id; `LEAD` chỉ quét bảng một lần. Khoảng hở trong id là bình thường (sequence không quay lui khi rollback), đừng dùng id để đếm số đơn.
  en: |
    Another way is `generate_series(min, max)` anti-joined with `orders`, but that builds every id; `LEAD` scans the table once. Gaps in ids are normal (sequences do not roll back), so never use ids to count orders.
---
