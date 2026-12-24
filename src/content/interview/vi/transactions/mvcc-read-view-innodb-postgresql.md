---
title: "MVCC hoạt động thế nào ở InnoDB và PostgreSQL? Read view được tạo khi nào?"
level: mid
access: pro
order: 140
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
  wrong:
    - "`BEGIN` thường chưa tạo read view. Muốn tạo ngay phải dùng `START TRANSACTION WITH CONSISTENT SNAPSHOT`."
    - "Mốc của RR là câu đọc đầu tiên chứ không phải lúc `BEGIN`. B commit trước mốc đó nên A thấy."
    - "Kết quả đúng, lý do sai: ở RR, read view của câu SELECT đầu được dùng suốt transaction. Mỗi câu một read view là READ COMMITTED."
---

## Trả lời ngắn

**MVCC** giữ **nhiều phiên bản** của dòng để **người đọc không chặn người ghi**. **InnoDB** để bản cũ trong **undo log**; **PostgreSQL** để ngay trong bảng, chờ **VACUUM** dọn.

```mermaid
flowchart TD
  S["SELECT thường"] --> V["Read view<br/>RR: tạo ở SELECT đầu"]
  V --> R["Bản mới nhất của dòng<br/>DB_TRX_ID"]
  R -->|"chưa thấy được"| U["Lần theo undo<br/>qua DB_ROLL_PTR"]
  U --> O["Phiên bản cũ hợp lệ"]
  F["FOR UPDATE, UPDATE"] -->|"current read"| R
```






**3 ý phải nói:**

1. Đọc bản chụp, không chờ người ghi.
2. RR chụp ở câu SELECT đầu tiên.
3. `FOR UPDATE` đọc bản mới nhất.

## 1. Bản chụp được tạo khi nào?

Giống chụp ảnh căn phòng: bạn nhìn ảnh, người khác vẫn dọn phòng thoải mái mà không ai chờ ai.

- **REPEATABLE READ**: chụp ở **câu SELECT đầu tiên** (không phải lúc `BEGIN`), dùng suốt transaction.
- **READ COMMITTED**: **mỗi câu** chụp một bản mới.

## 2. Vì sao một transaction đọc ra hai kết quả?

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (bản chụp)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (bản mới nhất)
```

SELECT thường đọc **bản chụp**; `FOR UPDATE`, UPDATE, DELETE đọc **bản mới nhất đã commit** và khoá nó.

## 3. InnoDB và PostgreSQL khác nhau ra sao?

| | InnoDB | PostgreSQL |
|---|---|---|
| Bản cũ ở đâu | Undo log | Ngay trong bảng |
| Dọn dẹp | Purge | VACUUM |
| Rủi ro | Undo phình | Bảng phình, wraparound |

## Câu hỏi nối tiếp

- **Transaction dài hại MVCC thế nào?** Giữ bản chụp cũ, database không dọn được bản nào mới hơn.
- **Wraparound là gì?** PostgreSQL hết số transaction id 32-bit, buộc ngừng ghi nếu VACUUM không kịp.
- **Bẫy:** "MVCC nghĩa là không có khoá." Ghi vẫn khoá dòng; MVCC chỉ giúp đọc khỏi chờ.
