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

Trong Oracle, mỗi câu DDL tự `COMMIT` trước và sau khi chạy. Câu thứ ba lỗi thì hai câu trước đã lưu hẳn. Vì vậy mỗi file migration chỉ nên có một câu DDL.

```mermaid
flowchart TD
  A["UPDATE 1.000 dòng"] --> B["ALTER TABLE<br/>commit trước và sau"] --> C["CREATE INDEX<br/>lỗi"] --> D["Không còn gì<br/>để rollback"]
```

**3 ý phải nói:**

1. DDL commit luôn DML đang mở.
2. Mỗi file một câu DDL.
3. Dọn tay, rồi mới `flyway repair`.

## 1. `ALTER TABLE` commit luôn `UPDATE` đứng trước

Chạy ba câu này trong cùng một session, `ROLLBACK` ở cuối không trả lại dòng nào:

```sql
UPDATE account SET status = 'ACTIVE';              -- chưa commit
ALTER TABLE account ADD (tier VARCHAR2(10 CHAR));  -- commit UPDATE, chạy, commit lần nữa
ROLLBACK;                                          -- không trả lại gì
```

Câu DDL đúng cú pháp nhưng lỗi lúc chạy, ví dụ cột đã có hay trùng tên index, vẫn commit phần trước nó. `TRUNCATE` cũng là DDL, chạy xong thì không rollback được.

## 2. Dọn phần đã chạy trước khi gọi `flyway repair`

Flyway ghi migration đó là failed trong bảng lịch sử và từ chối chạy tiếp. Cách xử lý:

1. Xem câu nào đã chạy, gỡ bằng `DROP COLUMN`, `DROP INDEX`.
2. Chạy `flyway repair` để xoá dòng failed khỏi bảng lịch sử.
3. Sửa script rồi chạy lại `migrate`.

`repair` không gỡ cột hay index đã tạo, nên bỏ qua bước 1 thì lần `migrate` sau báo cột đã tồn tại.

## 3. Tách mỗi câu DDL ra một file

File chỉ có một câu DDL mà lỗi thì bạn biết chắc câu nào chưa xong. Câu `UPDATE` để ở file riêng thì vẫn rollback được.

Script cũng nên chạy lại được. Oracle 23ai có `CREATE TABLE IF NOT EXISTS`; bản cũ hơn thì tra `user_tables` và `user_tab_columns` trước khi tạo.

## Câu hỏi nối tiếp

- **PostgreSQL và MySQL thì sao?** PostgreSQL cho DDL vào transaction, lỗi là bỏ hết, trừ vài câu như `CREATE INDEX CONCURRENTLY`. MySQL commit ngầm giống Oracle.
- **Đổi cột lúc bản cũ còn chạy?** Thêm cột mới, ghi cả hai, chuyển đọc, rồi mới bỏ cột cũ. Mỗi bước một lần deploy.
- **Bẫy:** `@Transactional` không ngăn được commit ngầm. Gọi `TRUNCATE` trong method đó thì mọi thứ đã ghi trước nó được commit, có exception cũng không rollback được.
