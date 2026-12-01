---
title: "MVCC hoạt động thế nào ở InnoDB và PostgreSQL? Read view được tạo khi nào?"
level: mid
access: pro
order: 130
subtopic: acid-isolation
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
quiz:
  question: "InnoDB, REPEATABLE READ: A `BEGIN` nhưng chưa chạy câu nào. B commit một thay đổi. Sau đó A mới `SELECT`. A thấy gì, vì sao?"
  options:
    - "Không thấy, vì read view được tạo lúc `BEGIN`"
    - "Không thấy, vì RR chỉ thấy dữ liệu trước khi A bắt đầu"
    - "Thấy, vì read view chỉ được tạo ở câu SELECT đầu tiên"
    - "Thấy, vì ở RR mỗi câu SELECT tạo một read view mới"
  answer: 2
  why: "Ở InnoDB, `BEGIN` chưa tạo read view; read view tạo ở câu SELECT đầu tiên rồi dùng suốt transaction. Mỗi câu một read view mới là hành vi của READ COMMITTED, không phải REPEATABLE READ."
---

## Trả lời ngắn

**MVCC** giữ nhiều phiên bản của một dòng để **người đọc không chặn người ghi**: mỗi transaction đọc từ một snapshot nhất quán. **InnoDB** sửa tại chỗ, bản cũ nằm trong **undo log**; **PostgreSQL** ghi **tuple mới**, bản cũ nằm lại trong bảng chờ VACUUM.

```mermaid
flowchart TD
  S["SELECT thường"] --> V["Read view<br/>RR: tạo ở SELECT đầu"]
  V --> R["Bản mới nhất của dòng<br/>DB_TRX_ID"]
  R -->|"chưa thấy được"| U["Lần theo undo<br/>qua DB_ROLL_PTR"]
  U --> O["Phiên bản cũ hợp lệ"]
  F["FOR UPDATE, UPDATE"] -->|"current read"| R
```

**3 ý phải nói:**

1. **InnoDB**: bản cũ trong **undo log**, dọn bằng purge; **PostgreSQL**: **tuple mới** trong bảng, dọn bằng **VACUUM** (rủi ro bloat, wraparound).
2. **REPEATABLE READ**: một read view tạo ở **câu SELECT đầu tiên**, dùng suốt transaction; **READ COMMITTED**: **mỗi câu** một read view.
3. **Snapshot read khác current read**: `FOR UPDATE`/`UPDATE`/`DELETE` đọc bản mới nhất đã commit, nên cùng transaction có thể thấy hai giá trị.

## 1. InnoDB dựng phiên bản cũ thế nào?

- **Read view** ghi lại các transaction id đang hoạt động lúc tạo.
- Mỗi dòng có **`DB_TRX_ID`** (ai sửa cuối) và **`DB_ROLL_PTR`** (con trỏ tới undo).
- Phiên bản nào "chưa thấy được" thì lần theo chuỗi undo để dựng bản cũ.

## 2. Vì sao cùng transaction đọc một dòng ra hai kết quả?

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (snapshot)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (current read, bản mới nhất)
```

SELECT thường đọc **snapshot**; `FOR UPDATE`, `UPDATE`, `DELETE` là **current read**: đọc bản mới nhất đã commit và khoá nó. Trộn hai kiểu là thấy hai "thế giới".

## 3. InnoDB và PostgreSQL khác nhau ra sao?

| Tiêu chí | InnoDB | PostgreSQL |
|---|---|---|
| Bản cũ ở đâu | Undo log | Ngay trong heap của bảng |
| Dọn dẹp | Purge thread | VACUUM / autovacuum |
| Rủi ro vận hành | History list length tăng, undo phình | Bloat bảng/index, transaction ID wraparound |
| UPDATE | Sửa tại chỗ | Ghi tuple mới, cập nhật mọi index (trừ HOT update) |

## 4. Wraparound là gì?

PostgreSQL dùng **transaction id 32-bit**; VACUUM phải "freeze" tuple cũ. Không freeze kịp (autovacuum bị chặn bởi transaction dài) thì DB tiến tới wraparound và **buộc ngừng nhận ghi** để bảo vệ dữ liệu.

## Câu hỏi nối tiếp

- **Transaction dài nguy hiểm với MVCC thế nào?** Ghim snapshot cũ: purge/VACUUM không dọn được gì mới hơn nó.
- **Bảng UPDATE nhiều trên PostgreSQL?** `fillfactor` thấp để có HOT update (cập nhật không đụng index), tinh chỉnh autovacuum theo bảng.
- **PostgreSQL RR tạo snapshot lúc nào?** Ở câu lệnh đầu tiên của transaction, không phải lúc `BEGIN`.
- **Bẫy:** "MVCC nghĩa là không có khoá." Ghi vẫn khoá dòng; MVCC chỉ giúp đọc không phải chờ.
