---
title: "Transaction từ bên trong: WAL, MVCC và undo log"
description: "Một job mở transaction rồi chờ API 40 phút, trong lúc đó database phải giữ lại 20.000 bản cũ của một dòng. Đi từ chỗ tìm ra job đó tới undo log, read view, VACUUM, và vì sao REPEATABLE READ của MySQL vẫn làm mất tiền."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [mvcc, undo-log, history-list-length, wal, isolation-level, vacuum]
---

> Cụm bài **Transaction và locking chuyên sâu**: **1. Transaction từ bên trong** · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

:::summary
Database giữ lại bản cũ của mỗi dòng để người đang đọc dở vẫn thấy dữ liệu nhất quán. Transaction mở lâu thì bản cũ không được dọn, MySQL dồn chúng vào undo log, PostgreSQL để ngay trong bảng. Đọc từ bản cũ rồi ghi đè lên bản mới là mất dữ liệu, và REPEATABLE READ của MySQL không cản việc đó.
:::

::::sheet
### Isolation level trong MySQL và PostgreSQL
Mỗi database cài đặt isolation level một kiểu. Chạy thử thì MySQL 8.4 và PostgreSQL 16 khác nhau ở ba chỗ.

| Chỗ khác | MySQL InnoDB | PostgreSQL |
| --- | --- | --- |
| READ UNCOMMITTED | Có dirty read | Như READ COMMITTED |
| Lost update ở REPEATABLE READ | Không chặn, mất 50 | Báo lỗi để chạy lại |
| SERIALIZABLE | Khoá dòng đã đọc, dễ deadlock | SSI huỷ một bên |

### Write-ahead logging và redo log
Khi commit, InnoDB ghi nối vào **redo log** rồi fsync, page dữ liệu ghi sau. Sau sự cố, nó chạy lại redo log và dùng undo log bỏ phần chưa commit.

```mermaid
flowchart TD
  A["UPDATE"] --> B["Sửa page trong buffer pool"]
  B --> C["Ghi redo vào log buffer"]
  C --> D["COMMIT: fsync redo log"]
  D --> E["Trả OK"]
  B -.-> F["Page bẩn flush sau"]
```

### MVCC trong InnoDB
Dòng trong bảng luôn là bản mới nhất, bản cũ được dựng lại từ **undo log**. **Read view** quyết định câu đọc thấy bản nào.

- Cột ẩn `DB_TRX_ID` ghi transaction sửa dòng, `DB_ROLL_PTR` trỏ về undo
- REPEATABLE READ tạo read view ở câu đọc đầu tiên
- READ COMMITTED tạo read view mới cho mỗi câu lệnh
- `FOR UPDATE` và `UPDATE` luôn đọc bản mới nhất (current read)

### Transaction mở lâu làm tăng history list length
Transaction mở lâu, kể cả chỉ đọc, làm InnoDB không dọn được bản cũ ở mọi bảng. Số bản cũ chờ dọn là **history list length** (HLL).

| Thời điểm | HLL | Một câu đọc |
| --- | --- | --- |
| Trước khi thử | 46 | 0,43 ms |
| Sau 20.000 update, job chưa commit | 20.001 | 26,8 ms |
| Job đã commit | 0 | |

### Nơi lưu bản cũ trong InnoDB và PostgreSQL
PostgreSQL không có undo log. `UPDATE` ghi bản mới ngay trong bảng, bản cũ thành dead tuple chờ VACUUM.

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Bản cũ nằm ở | Undo log | Ngay trong bảng |
| Rollback lớn | Rất lâu | Gần như tức thì |
| Dọn bản cũ | Purge | VACUUM, bảng dễ phình |

### Ghi nhớ
- Dùng SERIALIZABLE thì code phải chạy lại được cả transaction.
- Transaction mở lâu làm cả hai database không dọn được bản cũ.
### Điểm phỏng vấn
- Redo log và undo log khác gì? → Redo làm lại phần đã commit, undo huỷ phần chưa commit và dựng bản cũ.
- HLL tăng liên tục thì làm gì? → Tìm transaction già nhất trong `innodb_trx` và kết thúc nó.
- SERIALIZABLE trên PostgreSQL cần gì? → Vòng retry khi gặp lỗi `40001`.
### Lỗi thường gặp
- Tin REPEATABLE READ của InnoDB chặn được lost update.
- Đọc bằng `SELECT` thường để tính rồi ghi, thay vì dùng `FOR UPDATE`.
- Gõ `BEGIN` trên máy dev rồi quên commit, hoặc để rò connection.
::::

Một job báo cáo mở transaction, đọc một dòng trong bảng `hot`, rồi gọi API bên ngoài và chờ 40 phút. Trong lúc đó các service khác sửa đúng dòng ấy 20.000 lần. Job quay lại đọc dòng đó, vẫn theo khoá chính, thì mất 26,8 ms, trong khi lần đầu chỉ 0,43 ms.

## Tìm transaction mở lâu nhất trong MySQL và PostgreSQL

**Database chậm dần mà không có query mới thì tìm transaction mở lâu nhất trước tiên, vì nó giữ các bản cũ không cho dọn.**

```java
// MySQL: HLL và transaction già nhất
String hll = """
    SELECT count FROM information_schema.innodb_metrics
    WHERE name = 'trx_rseg_history_len'""";              // 20001 khi A còn mở, 0 sau commit
String oldestMy = """
    SELECT trx_id, trx_started, TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_s
    FROM information_schema.innodb_trx ORDER BY trx_started LIMIT 1""";

// PostgreSQL: ai đang giữ snapshot cũ
String oldestPg = """
    SELECT pid, state, now() - xact_start AS xact_age, backend_xmin
    FROM pg_stat_activity
    WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
    ORDER BY xact_start LIMIT 1""";
// VACUUM VERBOSE lúc đó: "5000 are dead but not yet removable"
```

Con số đầu tiên là history list length (HLL), số bản cũ đang chờ dọn:

| Lúc | HLL |
| --- | --- |
| Trước khi thử | 46 |
| Job (transaction A) còn chờ | 20.001 |
| Vài giây sau khi job commit | 0 |

Bản cũ chiếm chung bộ nhớ với dữ liệu thật, để lâu thì cả database chậm theo. Cách sửa là gọi API trước rồi mới mở transaction. Các kiểu mở lâu khác có ở [phần 2](https://steelreed.com/posts/transaction-gay-hai-va-cach-tim/).

## Lưu bản cũ của dòng trong undo log (MVCC)

**Transaction cũ đọc một dòng bằng cách lùi qua từng bản trong undo log, nên dòng bị sửa càng nhiều thì đọc càng chậm.**

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|"roll ptr"| U3["undo: về v3"]
  U3 -->|"roll ptr"| U2["undo: về v2"]
  U2 -->|"roll ptr"| U1["undo: về v1"]
  V["Read view cũ"] -.-> U1
```

1. Lần đọc đầu, job nhận một read view, dấu mốc "chỉ thấy những gì đã commit tới lúc này".
2. `UPDATE` sửa thẳng vào dòng trong bảng, cách quay về bản trước ghi vào undo log.
3. Job đọc lại, gặp bản sinh sau dấu mốc thì lùi về bản trước, 20.000 lần.

Giữ nhiều phiên bản để người đọc và người ghi khỏi chờ nhau gọi là MVCC.

| | InnoDB (MySQL) | PostgreSQL |
| --- | --- | --- |
| Bản cũ nằm ở | Undo log | Ngay trong bảng, chờ `VACUUM` |
| Rollback | Hoàn tác từng thay đổi. Kill transaction đã sửa một giờ có khi mất thêm cỡ một giờ | Gần như tức thì |
| Cái giá | Đọc bản cũ phải lùi từng bước | Bảng và index phình ra, `VACUUM` không dọn được khi còn ai giữ snapshot cũ |

## Tránh lost update ở REPEATABLE READ của MySQL

**Số nào sắp ghi lại thì đừng lấy từ `SELECT` thường, vì ở MySQL một bên cộng tiền có thể bị ghi đè mà không báo lỗi.**

Ví có 100, hai request cùng đọc 100 rồi tự tính trong code, một bên cộng 50, một bên cộng 10 và ghi sau:

| Database | Kết quả |
| --- | --- |
| MySQL | 110, mất 50, không có lỗi (lost update) |
| PostgreSQL | Bên ghi sau nhận `could not serialize access due to concurrent update` và phải chạy lại |

`SELECT` thường nhìn theo read view, còn `UPDATE` và `SELECT ... FOR UPDATE` luôn làm việc với bản mới nhất. InnoDB không biết số 110 được tính từ bản cũ. Các cách tránh:

- Viết `SET balance = balance + 10`, gọn nhất.
- Phải tính trong code thì đọc bằng `FOR UPDATE`.
- Dùng SERIALIZABLE và viết vòng chạy lại transaction khi gặp deadlock (MySQL) hoặc lỗi `40001` (PostgreSQL).

Read view sinh ra ở câu đọc đầu tiên, `BEGIN` chưa tạo gì. Ở READ COMMITTED thì mỗi câu lệnh có một read view mới. Xem thêm [isolation level và locking](https://steelreed.com/posts/transaction-isolation-locking/).

## Khôi phục dữ liệu đã commit bằng redo log (WAL)

**Redo log giữ lại những gì đã commit khi mất điện, còn undo log bỏ đi những gì chưa commit.**

Lúc commit, database ghi nối mô tả thay đổi vào cuối redo log, đợi đĩa xác nhận rồi trả lời "xong". Ghi dòng về đúng chỗ trong file dữ liệu để sau, vì ghi rải rác thì chậm. PostgreSQL gọi log này là WAL.

Khi bật lại sau mất điện:

1. Chạy lại redo log để lấy lại những gì đã commit.
2. Dùng undo log bỏ những gì chưa commit. PostgreSQL không cần bước này, bản ghi dở dang nằm đó và bị coi như không có.

## Bài tập

### Bài 1: SELECT và SELECT FOR UPDATE đọc ra hai số khác nhau

Trong một transaction REPEATABLE READ trên MySQL, AI viết: `SELECT balance` (ra 100), gọi API tỉ giá 2 giây, `SELECT balance ... FOR UPDATE` (ra 150), rồi `UPDATE ... SET balance = 100 + 10`. Nó giải thích "REPEATABLE READ bảo đảm đọc lặp lại nên không sao". Sai ở đâu?

::::deep[Lời giải Bài 1]
Câu đầu đọc theo read view, câu sau đọc bản mới nhất. Giữa hai câu, có người đã cộng 50 và commit. Code cầm số 100 đi tính nên ghi đè thành 110, mất 50.

Gọi API tỉ giá trước khi mở transaction, rồi dùng `SET balance = balance + 10`, hoặc đọc bằng `FOR UPDATE` ngay từ câu đầu.
::::

### Bài 2: Đặt cảnh báo cho transaction mở lâu

Bạn muốn biết chuyện như đầu bài trước khi người dùng than chậm. Theo dõi số nào, đặt ngưỡng ra sao, và cảnh báo nào sẽ báo trước?

::::deep[Lời giải Bài 2]
Đặt hai cái. Một là tuổi của transaction già nhất trong `innodb_trx`, quá 5 phút thì báo. Hai là `trx_rseg_history_len`, cao hơn mức ngày thường nhiều lần và kéo dài 10 phút.

Cái đầu thường báo trước và chỉ ra luôn transaction gây lỗi. Cái sau phát hiện được trường hợp không ai mở quá lâu nhưng nhiều transaction vừa vừa nối đuôi nhau. Không có ngưỡng HLL chung cho mọi hệ thống, hãy xem mức nền của mình vài ngày rồi mới đặt. Job nào vốn chạy lâu thì cho user database riêng để loại nó ra.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| write-ahead logging | /raɪt əˈhed ˈlɑː.ɡɪŋ/ | ghi log trước khi ghi dữ liệu | "Write-ahead logging turns random writes into sequential ones at commit time." |
| redo log | /ˈriː.duː lɑːɡ/ | log làm lại | "After a crash, InnoDB replays the redo log from the last checkpoint." |
| undo log | /ˈʌn.duː lɑːɡ/ | log quay lại | "Old row versions are rebuilt from the undo log." |
| read view | /riːd vjuː/ | ảnh chụp dùng để đọc (InnoDB) | "In repeatable read, the read view is created at the first consistent read." |
| current read | /ˈkɝː.ənt riːd/ | đọc bản mới nhất, có khoá | "SELECT FOR UPDATE is a current read, so it ignores the snapshot." |
| purge | /pɝːdʒ/ | dọn phiên bản cũ | "Purge can't remove undo records that an old read view still needs." |
| history list length | /ˈhɪs.tər.i lɪst leŋθ/ | số undo chưa dọn | "A growing history list length usually means a transaction was left open." |
| dead tuple | /ded ˈtuː.pəl/ | dòng chết (PostgreSQL) | "VACUUM reported five thousand dead tuples that were not yet removable." |
| bloat | /bloʊt/ | phình to | "Frequent updates cause table bloat if autovacuum can't keep up." |
| serialization failure | /ˌsɪr.i.ə.ləˈzeɪ.ʃən ˈfeɪl.jɚ/ | lỗi tuần tự hoá | "Under SSI, a serialization failure means you retry the whole transaction." |
