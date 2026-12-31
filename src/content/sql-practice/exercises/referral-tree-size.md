---
order: 34
difficulty: hard
minutes: 16
access: pro
kind: write
orderMatters: false
tables: [users]
title:
  vi: "Mỗi người kéo về bao nhiêu người, tính cả gián tiếp"
  en: "How many people each user brought in, directly or not"
prompt:
  vi: |
    `users.referred_by` là người giới thiệu. A giới thiệu B, B giới thiệu C, thì C cũng nhờ A mà tới.

    **Yêu cầu**

    Với mỗi người đã giới thiệu được ai đó, đếm số người giới thiệu trực tiếp và tổng số người ở mọi tầng bên dưới.

    **Đầu ra**

    - Cột: `user_id`, `direct`, `total` (gồm cả trực tiếp, không tính chính người đó).
  en: |
    `users.referred_by` is the person who referred the user. If A refers B and B refers C, then C also came through A.

    **Task**

    For each user who referred at least one person, count the direct referrals and everyone at any level below.

    **Output**

    - Columns: `user_id`, `direct`, `total` (direct ones included, the user not included).
hints:
  - vi: "Số tầng không biết trước, nên cần `WITH RECURSIVE`."
    en: "The number of levels is not known in advance, so this needs `WITH RECURSIVE`."
  - vi: "Bắt đầu từ mọi cặp (người giới thiệu, người được giới thiệu), và giữ nguyên người đầu tiên trong cột `root_id` khi đi xuống."
    en: "Start from every pair (referrer, referred) and carry the first person along in a `root_id` column as you go down."
  - vi: "Mang theo cột `level` để đếm riêng tầng 1: `COUNT(*) FILTER (WHERE level = 1)`."
    en: "Carry a `level` column to count level 1 separately: `COUNT(*) FILTER (WHERE level = 1)`."
solution: |
  WITH RECURSIVE tree AS (
    SELECT referred_by AS root_id, id, 1 AS level
    FROM users
    WHERE referred_by IS NOT NULL
    UNION ALL
    SELECT t.root_id, u.id, t.level + 1
    FROM tree t
    JOIN users u ON u.referred_by = t.id
  )
  SELECT root_id AS user_id,
         COUNT(*) FILTER (WHERE level = 1) AS direct,
         COUNT(*) AS total
  FROM tree
  GROUP BY root_id;
explain:
  vi: |
    Phần trên `UNION ALL` chạy một lần, phần dưới chạy lặp lại trên các dòng vừa tìm được cho tới khi không còn dòng mới. Cách này dùng cho mọi dữ liệu dạng cây: danh mục, sơ đồ tổ chức, bình luận trả lời nhau. Nếu dữ liệu có vòng (A giới thiệu B, B lại giới thiệu A) thì truy vấn chạy mãi, nên thêm `CYCLE id SET is_cycle USING path`.
  en: |
    The part above `UNION ALL` runs once; the part below repeats on the rows just found until nothing new comes out. It works for any tree: categories, org charts, nested comments. If the data has a loop (A refers B and B refers A) the query never ends, so add `CYCLE id SET is_cycle USING path`.
mistakes:
  - sql: |
      SELECT referred_by AS user_id, COUNT(*) AS direct, COUNT(*) AS total
      FROM users
      WHERE referred_by IS NOT NULL
      GROUP BY referred_by;
    why:
      vi: "Người 4 ra 3 thay vì 10. Câu này chỉ đếm tầng đầu tiên, chưa đi xuống người được họ giới thiệu tiếp."
      en: "User 4 gives 3 instead of 10. This counts the first level only and never goes down to the people they referred in turn."
  - sql: |
      SELECT a.referred_by AS user_id, COUNT(DISTINCT a.id) AS direct,
             COUNT(DISTINCT a.id) + COUNT(b.id) AS total
      FROM users a
      LEFT JOIN users b ON b.referred_by = a.id
      WHERE a.referred_by IS NOT NULL
      GROUP BY a.referred_by;
    why:
      vi: "Người 4 ra 6 thay vì 10. Mỗi lần `JOIN` đi xuống thêm đúng một tầng, còn cây này sâu hơn hai tầng."
      en: "User 4 gives 6 instead of 10. Each `JOIN` goes down exactly one more level, and this tree is deeper than two."
  - sql: |
      WITH RECURSIVE tree AS (
        SELECT id AS root_id, id, 0 AS level FROM users WHERE referred_by IS NULL
        UNION ALL
        SELECT t.root_id, u.id, t.level + 1
        FROM tree t
        JOIN users u ON u.referred_by = t.id
      )
      SELECT root_id AS user_id,
             COUNT(*) FILTER (WHERE level = 1) AS direct,
             COUNT(*) FILTER (WHERE level > 0) AS total
      FROM tree
      GROUP BY root_id
      HAVING COUNT(*) > 1;
    why:
      vi: "Chỉ ra 4 người. Đệ quy bắt đầu từ người không ai giới thiệu, nên người ở giữa cây như 11 và 10 không có dòng riêng."
      en: "Only 4 users appear. The recursion starts from people nobody referred, so users in the middle of the tree, such as 11 and 10, get no row."
  - sql: |
      WITH RECURSIVE tree AS (
        SELECT id AS root_id, id, 0 AS level FROM users
        UNION ALL
        SELECT t.root_id, u.id, t.level + 1
        FROM tree t
        JOIN users u ON u.referred_by = t.id
      )
      SELECT root_id AS user_id,
             COUNT(*) FILTER (WHERE level = 1) AS direct,
             COUNT(*) AS total
      FROM tree
      GROUP BY root_id
      HAVING COUNT(*) > 1;
    why:
      vi: "Mọi `total` đều dư 1, người 4 ra 11 thay vì 10. Đệ quy bắt đầu từ chính người đó (`level` 0) nên họ cũng bị đếm."
      en: "Every `total` is 1 too high, user 4 gives 11 instead of 10. The recursion starts from the user (`level` 0), so they are counted too."
---
