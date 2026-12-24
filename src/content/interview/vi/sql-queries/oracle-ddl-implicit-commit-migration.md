---
title: "Migration trên Oracle lỗi giữa chừng: vì sao không rollback được, và viết script thế nào?"
level: mid
access: pro
order: 750
subtopic: oracle
tags: [oracle, flyway, migration, transaction]
posts: [transaction-gay-hai-va-cach-tim, database-phan-3]
related: [online-ddl-schema-migration-production, sql-ddl-dml-delete-truncate-drop, oracle-varchar2-byte-vs-char]
quiz:
  question: "Script Flyway trên Oracle: `UPDATE` 1.000 dòng, `ALTER TABLE` thêm cột, rồi `CREATE INDEX` bị lỗi. Database lúc này ra sao?"
  options:
    - "Như chưa chạy gì, cả script được rollback"
    - "1.000 dòng đã sửa và cột mới vẫn còn"
    - "Cột mới còn, 1.000 dòng được trả về như cũ"
    - "1.000 dòng đã sửa còn, cột mới bị bỏ"
  answer: 1
  why: "Mỗi câu DDL tự commit trước và sau khi chạy. `ALTER TABLE` đã commit cả `UPDATE` phía trước, nên lúc `CREATE INDEX` lỗi thì không còn gì để rollback."
  wrong:
    - "Đó là PostgreSQL: DDL nằm trong transaction, lỗi thì bỏ hết. Oracle không làm được vậy."
    - "`ALTER TABLE` commit mọi thứ đang mở trước khi chạy, gồm cả `UPDATE`."
    - "DDL chạy xong cũng tự commit, nên cột mới nằm hẳn trong bảng."
---

## Trả lời ngắn

Trong Oracle, **mỗi câu DDL tự `COMMIT` trước và sau khi chạy**. Câu thứ ba lỗi thì hai câu trước đã lưu hẳn. Nên **mỗi file migration một câu DDL**.

```mermaid
flowchart LR
  A["UPDATE 1.000 dòng"] --> B["ALTER TABLE<br/>commit trước và sau"] --> C["CREATE INDEX<br/>lỗi"] --> D["Không còn gì<br/>để rollback"]
```

**3 ý phải nói:**

1. DDL commit luôn phần DML đang mở trước nó.
2. Mỗi file một câu DDL.
3. Lỗi thì dọn tay, rồi mới `flyway repair`.

## 1. Commit ngầm xảy ra lúc nào?

```sql
UPDATE account SET status = 'ACTIVE';              -- chưa commit
ALTER TABLE account ADD (tier VARCHAR2(10 CHAR));  -- commit UPDATE, chạy, commit lần nữa
ROLLBACK;                                          -- không trả lại gì
```

Câu DDL đúng cú pháp mà lỗi lúc chạy (cột đã có, tên index trùng) thì lần commit phía trước vẫn xảy ra. `TRUNCATE` cũng là DDL.

## 2. Flyway báo lỗi giữa chừng thì làm gì?

Flyway ghi migration đó là **failed** và từ chối chạy tiếp.

1. Bỏ tay phần đã chạy: `DROP COLUMN`, `DROP INDEX`.
2. `flyway repair` để xoá dòng failed khỏi bảng lịch sử.
3. Sửa script, chạy lại `migrate`.

`repair` chỉ sửa bảng lịch sử. Bảng, cột, index đã tạo vẫn nằm đó.

## 3. Viết script thế nào cho đỡ khổ?

- **Một file, một câu DDL.** Lỗi thì biết chắc chỉ câu đó chưa xong.
- **Tách DML ra file riêng.** Sửa dữ liệu lỗi thì còn rollback được.
- **Viết cho chạy lại được.** Oracle 23ai có `CREATE TABLE IF NOT EXISTS`. Bản cũ hơn thì tra `user_tab_columns` trước.

## Câu hỏi nối tiếp

- **PostgreSQL và MySQL thì sao?** PostgreSQL cho DDL vào transaction, lỗi là bỏ hết, trừ vài câu như `CREATE INDEX CONCURRENTLY`. MySQL commit ngầm giống Oracle.
- **Đổi cột lúc bản cũ còn chạy?** Thêm cột mới, ghi cả hai, chuyển đọc, rồi mới bỏ cột cũ.
- **Bẫy:** "Có `@Transactional` bọc ngoài thì an toàn." Gọi `TRUNCATE` trong method đó là commit luôn mọi thứ đã ghi trước nó.
