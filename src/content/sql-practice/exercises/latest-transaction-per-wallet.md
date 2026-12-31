---
order: 36
difficulty: medium
minutes: 10
access: pro
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: "Giao dịch thành công gần nhất của mỗi ví"
  en: "The latest successful transaction of each wallet"
prompt:
  vi: |
    Màn hình danh sách ví cần hiện giao dịch gần nhất của từng ví.

    **Yêu cầu**

    Với mỗi ví có giao dịch **thành công**, lấy giao dịch thành công mới nhất theo `created_at`; nếu cùng giờ thì lấy `id` lớn hơn.

    **Đầu ra**

    - Cột: `wallet_id`, `transaction_id`, `type`, `amount`.
  en: |
    The wallet list screen shows the latest transaction of each wallet.

    **Task**

    For each wallet with **successful** transactions, take the newest successful one by `created_at`; on a tie, the larger `id`.

    **Output**

    - Columns: `wallet_id`, `transaction_id`, `type`, `amount`.
hints:
  - vi: "`DISTINCT ON (wallet_id)` giữ một dòng cho mỗi ví: dòng đứng đầu theo `ORDER BY`."
    en: "`DISTINCT ON (wallet_id)` keeps one row per wallet: the first one in `ORDER BY`."
  - vi: "`ORDER BY` phải bắt đầu bằng `wallet_id`, rồi tới `created_at DESC, id DESC`."
    en: "`ORDER BY` must start with `wallet_id`, then `created_at DESC, id DESC`."
solution: |
  SELECT DISTINCT ON (wallet_id) wallet_id, id AS transaction_id, type, amount
  FROM transactions
  WHERE status = 'success'
  ORDER BY wallet_id, created_at DESC, id DESC;
explain:
  vi: |
    `DISTINCT ON` là của riêng PostgreSQL; ở MySQL hay Oracle thì dùng `ROW_NUMBER() … = 1`. Bảng lớn thì cần index `(wallet_id, created_at DESC, id DESC)`. `id` lớn hơn không có nghĩa là mới hơn: dữ liệu nhập bù, nhiều server cùng ghi đều làm lệch thứ tự.
  en: |
    `DISTINCT ON` is PostgreSQL only; on MySQL or Oracle use `ROW_NUMBER() … = 1`. A large table needs the index `(wallet_id, created_at DESC, id DESC)`. A larger `id` does not mean newer: late imports and several servers writing at once both break that order.
mistakes:
  - sql: |
      SELECT t.wallet_id, t.id AS transaction_id, t.type, t.amount
      FROM transactions t
      JOIN (
        SELECT wallet_id, MAX(id) AS id
        FROM transactions
        WHERE status = 'success'
        GROUP BY wallet_id
      ) m ON m.id = t.id;
    why:
      vi: "Ví 5 ra giao dịch 3004 thay vì 172. Id 3004 lớn hơn nhưng xảy ra trước: `id` lớn nhất không phải lúc nào cũng mới nhất."
      en: "Wallet 5 gives transaction 3004 instead of 172. Id 3004 is larger but happened earlier: the largest `id` is not always the newest."
  - sql: |
      SELECT wallet_id, transaction_id, type, amount
      FROM (
        SELECT DISTINCT ON (wallet_id) wallet_id, id AS transaction_id, type, amount, status
        FROM transactions
        ORDER BY wallet_id, created_at DESC, id DESC
      ) d
      WHERE status = 'success';
    why:
      vi: "Thiếu 5 ví, trong đó có ví 3 và 14. Giao dịch mới nhất của các ví này không thành công nên cả ví bị bỏ. Lọc `status` trước khi chọn dòng mới nhất."
      en: "5 wallets are missing, including 3 and 14. Their newest transaction did not succeed, so the whole wallet is dropped. Filter `status` before picking the newest row."
  - sql: |
      SELECT DISTINCT ON (wallet_id) wallet_id, id AS transaction_id, type, amount
      FROM transactions
      ORDER BY wallet_id, created_at DESC, id DESC;
    why:
      vi: "Ví 3 ra giao dịch 176 thay vì 146. Giao dịch 176 mới hơn nhưng chưa thành công: thiếu điều kiện `status`."
      en: "Wallet 3 gives transaction 176 instead of 146. Transaction 176 is newer but did not succeed: the `status` condition is missing."
  - sql: |
      SELECT wallet_id, MAX(id) AS transaction_id, MAX(type) AS type, MAX(amount) AS amount
      FROM transactions
      WHERE status = 'success'
      GROUP BY wallet_id;
    why:
      vi: "Ví 1 ra `withdraw` 170.00, trong khi giao dịch 150 là `transfer_in` 50.00. Mỗi `MAX` lấy từ một dòng khác nhau rồi ghép lại thành giao dịch không có thật."
      en: "Wallet 1 shows `withdraw` 170.00, but transaction 150 is a `transfer_in` of 50.00. Each `MAX` comes from a different row, and together they describe a transaction that never happened."
---
