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

Một job báo cáo mở transaction, đọc một dòng trong bảng `hot`, rồi gọi API bên ngoài và chờ 40 phút. Trong lúc đó các service khác vẫn chạy bình thường, sửa đúng dòng ấy 20.000 lần. Khi job quay lại đọc dòng đó lần nữa, vẫn theo khoá chính, câu lệnh mất 26,8 ms. Lần đầu nó chỉ mất 0,43 ms.

Không ai đổi query, bảng cũng không to ra. Phần tăng lên là số bản cũ mà MySQL phải giữ lại vì job kia. Service nào đọc bản mới nhất thì vẫn nhanh, khoảng 0,2 ms, nhưng các bản cũ chiếm chung bộ nhớ với dữ liệu thật và chưa dọn được. Để lâu thì cả database chậm theo.

## Tìm transaction mở lâu nhất trong MySQL và PostgreSQL

Database chậm dần mà không có query nào mới thì mình tìm transaction mở lâu nhất trước tiên:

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

Con số đầu tiên gọi là history list length (HLL), số bản cũ đang chờ dọn. Trước khi thử là 46, lúc job (transaction A trong chú thích) còn chờ là 20.001, job commit vài giây sau thì về 0. Với job này, cách sửa là gọi API trước rồi mới mở transaction. [Phần 2](https://steelreed.com/posts/transaction-gay-hai-va-cach-tim/) nói về các kiểu transaction mở lâu khác.

## Lưu bản cũ của dòng trong undo log (MVCC)

Khi bạn `UPDATE`, InnoDB sửa thẳng vào dòng trong bảng, nên bảng luôn chứa bản mới nhất. Cách quay về bản trước đó được ghi vào undo log, giống Ctrl+Z, và mỗi bản có con trỏ tới bản trước nó.

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|"roll ptr"| U3["undo: về v3"]
  U3 -->|"roll ptr"| U2["undo: về v2"]
  U2 -->|"roll ptr"| U1["undo: về v1"]
  V["Read view cũ"] -.-> U1
```

Lần đọc đầu tiên, job nhận một read view, tức là dấu mốc "chỉ thấy những gì đã commit tới lúc này". Quay lại đọc, nó gặp bản mới nhất, thấy bản này sinh sau dấu mốc, nên theo con trỏ lùi về bản trước. Phải lùi 20.000 lần mới tới bản được phép thấy, và 26 ms kia mất ở đó. Kiểu giữ nhiều phiên bản để người đọc và người ghi khỏi chờ nhau gọi là MVCC.

Undo log cũng là thứ được dùng khi rollback. Vì vậy kill một transaction đã sửa dữ liệu suốt một giờ thì nó không dừng ngay được. MySQL phải hoàn tác từng thay đổi, có khi mất thêm cỡ một giờ.

PostgreSQL chọn cách khác. `UPDATE` ghi một bản mới vào ngay trong bảng, bản cũ nằm lại đó chờ `VACUUM` dọn. Rollback nhờ vậy gần như tức thì. Đổi lại, bảng và index phình ra khi update nhiều, và một transaction giữ snapshot cũ thì `VACUUM` chạy bao nhiêu lần cũng không dọn được, như dòng "not yet removable" ở trên.

## Tránh lost update ở REPEATABLE READ của MySQL

Ví có 100. Hai request cùng cộng tiền, một bên 50, một bên 10. Cả hai chạy ở REPEATABLE READ, cùng đọc thấy 100, tự tính trong code rồi ghi, bên cộng 10 ghi sau. Trên MySQL kết quả là 110, mất 50, không có lỗi nào hiện ra. Hiện tượng này gọi là lost update (mất cập nhật). Trên PostgreSQL bên ghi sau nhận `could not serialize access due to concurrent update` và phải chạy lại.

MySQL không phát hiện được vì hai loại câu lệnh nhìn dữ liệu khác nhau. `SELECT` thường nhìn theo read view. `UPDATE` và `SELECT ... FOR UPDATE` thì bỏ qua read view, luôn làm việc với bản mới nhất. Ghi 110 lên bản mới nhất là hợp lệ, InnoDB không biết con số đó được tính từ bản cũ.

Vì vậy số nào sắp ghi lại thì đừng lấy từ `SELECT` thường. Viết `SET balance = balance + 10` là gọn nhất. Phải tính trong code thì đọc bằng `FOR UPDATE`. Nâng lên SERIALIZABLE cũng chặn được, nhưng khi đó bạn phải viết vòng chạy lại cả transaction, vì MySQL sẽ báo deadlock còn PostgreSQL báo lỗi `40001`.

Có một chi tiết hay bị nhớ nhầm: read view sinh ra ở câu đọc đầu tiên, `BEGIN` chưa tạo gì cả. Ở READ COMMITTED thì mỗi câu lệnh có một read view mới. Các mức còn lại có ở bài [isolation level và locking](https://steelreed.com/posts/transaction-isolation-locking/).

## Khôi phục dữ liệu đã commit bằng redo log (WAL)

Còn một loại log nữa hay bị lẫn với undo. Lúc commit, database chưa ghi dòng vừa sửa về đúng chỗ của nó trong file dữ liệu, vì ghi rải rác như vậy chậm. Nó ghi nối một đoạn mô tả thay đổi vào cuối redo log, đợi đĩa xác nhận rồi trả lời "xong". PostgreSQL gọi log này là WAL.

Mất điện thì lúc bật lại, database chạy lại redo log để lấy lại những gì đã commit, rồi dùng undo log bỏ đi những gì chưa. PostgreSQL thì khỏi bước sau, bản ghi của transaction dở dang nằm đó và bị coi như không có. Phỏng vấn hỏi hai log khác nhau thế nào thì kể tình huống mất điện này là đủ.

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
