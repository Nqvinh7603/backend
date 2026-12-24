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
mistakes:
  - sql: |
      SELECT id AS gap_start, next_id AS gap_end
      FROM (SELECT id, LEAD(id) OVER (ORDER BY id) AS next_id FROM orders) s
      WHERE next_id - id > 1
      ORDER BY gap_start;
    why:
      vi: "Khoảng đầu tiên ra 12–16 thay vì 13–15. Id 12 và 16 vẫn tồn tại, nằm hai bên khoảng hở, còn đề cần id đầu và id cuối bị thiếu: xem lại hai cột trong `SELECT`."
      en: "The first gap shows 12–16 instead of 13–15. Ids 12 and 16 exist, on either side of the gap, while the task wants the first and last missing id: check the two columns in `SELECT`."
  - sql: |
      SELECT g.id AS gap_start, g.id AS gap_end
      FROM generate_series((SELECT MIN(id) FROM orders), (SELECT MAX(id) FROM orders)) AS g(id)
      LEFT JOIN orders o ON o.id = g.id
      WHERE o.id IS NULL
      ORDER BY gap_start;
    why:
      vi: "Ra 8 dòng, mỗi id thiếu một dòng, nên 13, 14 và 15 chưa gộp thành một khoảng. Truy vấn mới tìm ra từng id bị thiếu, chưa có bước gom các id liền nhau."
      en: "8 rows, one per missing id, so 13, 14 and 15 are not merged into one gap. The query finds each missing id, but has no step that groups neighbouring ids."
  - sql: |
      SELECT o.id + 1 AS gap_start,
             (SELECT MIN(n.id) - 1 FROM orders n WHERE n.id > o.id) AS gap_end
      FROM orders o
      WHERE NOT EXISTS (SELECT 1 FROM orders n WHERE n.id = o.id + 1)
      ORDER BY gap_start;
    why:
      vi: "Thừa một dòng bắt đầu từ 76 với `gap_end` là NULL. Đơn 75 là đơn cuối nên không có id kế tiếp: đó là hết bảng, không phải khoảng hở, và `WHERE` chưa loại trường hợp này."
      en: "There is an extra row starting at 76 with a NULL `gap_end`. Order 75 is the last one and has no next id: that is the end of the table, not a gap, and `WHERE` does not exclude it yet."
  - sql: |
      SELECT MIN(id) AS gap_start, MAX(id) AS gap_end
      FROM (SELECT id, id - ROW_NUMBER() OVER (ORDER BY id) AS grp FROM orders) s
      GROUP BY grp
      ORDER BY gap_start;
    why:
      vi: "Đây là các dãy id đang có (1–12, 16–26, …), không phải khoảng hở. Gom theo `id - ROW_NUMBER()` cho ra từng dãy id liền nhau; khoảng hở nằm giữa hai dãy kề nhau."
      en: "These are the runs of ids that exist (1–12, 16–26, …), not the gaps. Grouping by `id - ROW_NUMBER()` finds runs of consecutive ids; a gap lies between two neighbouring runs."
---
