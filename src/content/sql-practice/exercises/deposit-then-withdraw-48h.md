---
order: 28
difficulty: hard
minutes: 15
access: pro
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: "Nạp xong rút ngay trong 48 giờ"
  en: "Money in, then straight out within 48 hours"
prompt:
  vi: |
    Đội chống gian lận tìm ví chỉ dùng để trung chuyển: tiền vừa nạp vào đã đi ra.

    **Yêu cầu**

    Chỉ xét giao dịch **thành công**. Tìm các giao dịch `deposit` mà giao dịch **ngay sau đó** của cùng ví là `withdraw` hoặc `transfer_out`, và xảy ra **không quá 48 giờ** sau (đúng 48 giờ vẫn tính).

    Trong một ví, xếp giao dịch theo `created_at`, rồi `id`.

    **Đầu ra**

    - Cột: `wallet_id`, `deposit_id`, `out_id` (id của giao dịch tiền ra).
  en: |
    The fraud team looks for wallets used only to pass money through: a deposit comes in and goes straight out.

    **Task**

    Look only at **successful** transactions. Find each `deposit` where the **very next** transaction of the same wallet is a `withdraw` or `transfer_out` and happens **no more than 48 hours** later (exactly 48 hours counts).

    Within a wallet, order transactions by `created_at`, then `id`.

    **Output**

    - Columns: `wallet_id`, `deposit_id`, `out_id` (the id of the money-out transaction).
hints:
  - vi: "Từ mỗi dòng, bạn cần biết ba điều về dòng kế tiếp của cùng ví: `id`, `type`, `created_at`."
    en: "From each row you need three things about the wallet's next row: `id`, `type` and `created_at`."
  - vi: "Lấy cả ba bằng `LEAD(…) OVER w`, với `WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)` để khỏi viết lại ba lần."
    en: "Get all three with `LEAD(…) OVER w`, using `WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)` to avoid writing it three times."
  - vi: "Lọc `status = 'success'` **bên trong** CTE, để giao dịch hỏng không thành dòng kế tiếp. Lọc loại giao dịch và `next_at - created_at <= interval '48 hours'` ở ngoài."
    en: "Filter `status = 'success'` **inside** the CTE, so a failed transaction never becomes the next row. Filter the types and `next_at - created_at <= interval '48 hours'` outside."
solution: |
  WITH steps AS (
    SELECT wallet_id, id, type, created_at,
           LEAD(id) OVER w AS next_id,
           LEAD(type) OVER w AS next_type,
           LEAD(created_at) OVER w AS next_at
    FROM transactions
    WHERE status = 'success'
    WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)
  )
  SELECT wallet_id, id AS deposit_id, next_id AS out_id
  FROM steps
  WHERE type = 'deposit'
    AND next_type IN ('withdraw', 'transfer_out')
    AND next_at - created_at <= interval '48 hours';
explain:
  vi: |
    Chỗ đặt bộ lọc quyết định dòng nào là dòng kế tiếp. Lọc `status` trước `LEAD` thì bỏ được giao dịch hỏng; lọc `type` trước `LEAD` thì lại sai, vì mất các giao dịch xen giữa. Self join tìm được mọi cặp trong 48 giờ, nhưng không biết cặp nào liền nhau.
  en: |
    Where a filter sits decides which row is next. Filtering `status` before `LEAD` removes failed rows; filtering `type` before it would be wrong, because the rows in between vanish. A self join finds every pair within 48 hours but cannot tell which ones are adjacent.
mistakes:
  - sql: |
      WITH steps AS (
        SELECT wallet_id, id, type, created_at,
               LEAD(id) OVER w AS next_id,
               LEAD(type) OVER w AS next_type,
               LEAD(created_at) OVER w AS next_at
        FROM transactions
        WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)
      )
      SELECT wallet_id, id AS deposit_id, next_id AS out_id
      FROM steps
      WHERE type = 'deposit'
        AND next_type IN ('withdraw', 'transfer_out')
        AND next_at - created_at <= interval '48 hours';
    why:
      vi: "Giao dịch nạp 3009 ghép với 3010, một lần rút `failed`, thay vì 3011. Giao dịch hỏng phải bị loại trước khi tìm dòng kế tiếp."
      en: "Deposit 3009 is paired with 3010, a `failed` withdrawal, instead of 3011. Failed transactions must be removed before looking for the next row."
  - sql: |
      WITH steps AS (
        SELECT wallet_id, id, type, created_at,
               LEAD(id) OVER w AS next_id,
               LEAD(type) OVER w AS next_type,
               LEAD(created_at) OVER w AS next_at
        FROM transactions
        WHERE status = 'success'
        WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)
      )
      SELECT wallet_id, id AS deposit_id, next_id AS out_id
      FROM steps
      WHERE type = 'deposit'
        AND next_type IN ('withdraw', 'transfer_out')
        AND next_at - created_at < interval '48 hours';
    why:
      vi: "Thiếu ví 21: lần rút 3011 cách lần nạp 3009 đúng 48 giờ. Đề tính cả mốc này, còn phép so sánh đang bỏ nó."
      en: "Wallet 21 is missing: withdrawal 3011 comes exactly 48 hours after deposit 3009. The task includes that limit, but the comparison leaves it out."
  - sql: |
      WITH steps AS (
        SELECT wallet_id, id, type, created_at,
               LEAD(id) OVER w AS next_id,
               LEAD(type) OVER w AS next_type,
               LEAD(created_at) OVER w AS next_at
        FROM transactions
        WHERE status = 'success'
        WINDOW w AS (ORDER BY created_at, id)
      )
      SELECT wallet_id, id AS deposit_id, next_id AS out_id
      FROM steps
      WHERE type = 'deposit'
        AND next_type IN ('withdraw', 'transfer_out')
        AND next_at - created_at <= interval '48 hours';
    why:
      vi: "Giao dịch nạp bị ghép với tiền ra của ví khác, ví dụ 1 với 2. Thiếu `PARTITION BY wallet_id`, nên dòng kế tiếp là của bất kỳ ví nào."
      en: "Deposits are paired with money leaving other wallets, e.g. 1 with 2. Without `PARTITION BY wallet_id`, the next row can belong to any wallet."
  - sql: |
      WITH steps AS (
        SELECT wallet_id, id, type, created_at,
               LEAD(id) OVER w AS next_id,
               LEAD(type) OVER w AS next_type,
               LEAD(created_at) OVER w AS next_at
        FROM transactions
        WHERE status = 'success'
        WINDOW w AS (PARTITION BY wallet_id ORDER BY created_at, id)
      )
      SELECT wallet_id, id AS deposit_id, next_id AS out_id
      FROM steps
      WHERE type = 'deposit'
        AND next_type IN ('withdraw', 'transfer_out');
    why:
      vi: "Có 23 dòng thay vì 3, nhiều cặp cách nhau hơn 9 ngày. Truy vấn chưa kiểm khoảng cách 48 giờ."
      en: "There are 23 rows instead of 3, and many pairs are more than 9 days apart. The query does not check the 48-hour limit."
  - sql: |
      SELECT d.wallet_id, d.id AS deposit_id, o.id AS out_id
      FROM transactions d
      JOIN transactions o ON o.wallet_id = d.wallet_id
      WHERE d.type = 'deposit' AND d.status = 'success'
        AND o.type IN ('withdraw', 'transfer_out') AND o.status = 'success'
        AND o.created_at - d.created_at <= interval '48 hours';
    why:
      vi: "Ghép cả tiền ra xảy ra **trước** lần nạp, ví dụ 50 với 3011. Hiệu thời gian âm cũng nhỏ hơn 48 giờ, và self join không biết giao dịch nào là ngay sau."
      en: "Money that left **before** the deposit is paired too, e.g. 50 with 3011. A negative gap is also under 48 hours, and a self join cannot tell which one comes next."
---
