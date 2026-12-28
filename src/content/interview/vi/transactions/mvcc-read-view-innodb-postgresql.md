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

MVCC giữ nhiều phiên bản của một dòng để người đọc không chặn người ghi. InnoDB để bản cũ trong undo log, PostgreSQL để ngay trong bảng chờ VACUUM.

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

## 1. `SELECT` ra 500 nhưng `FOR UPDATE` ra 300

A đọc số dư, B trừ 200 rồi commit, sau đó A đọc lại kèm `FOR UPDATE`. Hai câu của A chung một transaction:

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (bản chụp)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (bản mới nhất)
```

SELECT thường đọc theo bản chụp (snapshot). `FOR UPDATE`, UPDATE và DELETE phải khoá dòng, nên InnoDB lấy bản mới nhất đã commit. PostgreSQL ở cùng mức này thì báo `could not serialize access due to concurrent update` và app phải chạy lại transaction.

## 2. Read view được tạo ở câu SELECT đầu tiên

Read view ghi lại những transaction nào còn đang chạy dở, để InnoDB biết thay đổi nào chưa được thấy. Ở REPEATABLE READ, `BEGIN` chưa tạo ra nó; câu SELECT đầu tiên mới tạo, rồi cả transaction dùng chung. Vì vậy B commit sau `BEGIN` nhưng trước SELECT đầu của A thì A vẫn thấy. READ COMMITTED tạo read view mới cho từng câu SELECT.

## 3. InnoDB dọn undo log, PostgreSQL dọn bảng

InnoDB sửa dòng tại chỗ và cất giá trị cũ vào undo log. Ai cần bản cũ thì lần theo `DB_ROLL_PTR`, hết người cần thì purge dọn. PostgreSQL ghi một bản dòng mới vào bảng, bản cũ nằm lại tới khi VACUUM dọn. Dọn không kịp thì InnoDB phình undo, PostgreSQL phình bảng.

## Câu hỏi nối tiếp

- **Transaction dài hại MVCC thế nào?** Nó giữ snapshot cũ, nên các phiên bản bị thay sau thời điểm đó chưa dọn được.
- **Wraparound là gì?** Transaction id của PostgreSQL có 32 bit; VACUUM không kịp thì database ngừng nhận lệnh ghi.
- **Bẫy:** Có MVCC thì ghi vẫn khoá dòng. Hai UPDATE vào cùng một dòng vẫn chờ nhau và vẫn có thể deadlock.
