---
title: "Transaction từ bên trong: WAL, MVCC và undo log"
description: "Chạy lại bốn isolation level trên MySQL 8.4 và PostgreSQL 16, đường đi của một lần ghi qua redo log, MVCC của InnoDB (undo log, read view, purge, history list length đo bằng số) so với PostgreSQL (xmin/xmax, dead tuple, VACUUM)."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [mvcc, undo-log, history-list-length, wal, isolation-level, vacuum]
---

> Cụm bài **Transaction và locking chuyên sâu**: **1. Transaction từ bên trong** · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

Bài này đi xuống dưới isolation level: database giữ lời hứa của transaction thế nào, và vì sao một transaction mở quá lâu làm chậm cả hệ thống. Đọc xong, bạn giải thích được redo, undo, MVCC và đo được cái giá của snapshot cũ. Nên đọc trước bài [transaction, isolation level và locking](/posts/transaction-isolation-locking).

:::summary
```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|"roll ptr"| U3["undo: về v3"]
  U3 -->|"roll ptr"| U2["undo: về v2"]
  U2 -->|"roll ptr"| U1["undo: về v1"]
  V["Read view cũ"] -.-> U1
```

- REPEATABLE READ của InnoDB **không** chặn lost update; của PostgreSQL thì có (báo lỗi để retry).
- **Redo log** làm lại cái đã commit (durability); **undo log** huỷ cái chưa commit và dựng bản cũ (atomicity, MVCC).
- **Read view** ở RR tạo ở câu đọc đầu tiên, không phải lúc `BEGIN`; `FOR UPDATE`/`UPDATE` đọc bản mới nhất.
- InnoDB giữ bản cũ trong undo log; PostgreSQL giữ ngay trong bảng (cần **VACUUM**).
- Transaction mở lâu, kể cả chỉ đọc, chặn dọn bản cũ: 20.000 bản chưa dọn làm một câu đọc chậm **~60 lần**.

**Đọc tiếp nếu:** database chậm dần mà không có query nào mới.
:::

::::sheet
### Isolation level chạy thật
Bảng "level nào chặn anomaly nào" là chuẩn SQL; mỗi database cài khác. Chạy thử trên **MySQL 8.4** và **PostgreSQL 16** thấy khác ở ba chỗ.

| Chỗ khác | MySQL InnoDB | PostgreSQL |
| --- | --- | --- |
| READ UNCOMMITTED | Dirty read thật | Như READ COMMITTED |
| Lost update ở RR | Không chặn, mất +50 | Báo lỗi để retry |
| SERIALIZABLE | Khoá dòng đọc, deadlock | SSI, huỷ một bên |

### Write-ahead logging
Commit chỉ cần ghi **redo log** tuần tự và fsync; page dữ liệu xuống đĩa sau. Crash thì làm lại redo, huỷ phần chưa commit bằng undo.

```mermaid
flowchart TD
  A["UPDATE"] --> B["Sửa page trong buffer pool"]
  B --> C["Ghi redo vào log buffer"]
  C --> D["COMMIT: fsync redo log"]
  D --> E["Trả OK"]
  B -.-> F["Page bẩn flush sau"]
```

### MVCC trong InnoDB
Dòng trong bảng luôn là bản mới nhất; bản cũ dựng lại bằng cách áp ngược chuỗi **undo**. **Read view** quyết định câu đọc thấy bản nào.

- Cột ẩn `DB_TRX_ID`, `DB_ROLL_PTR` trỏ về undo
- RR: read view tạo ở câu đọc đầu tiên
- RC: read view mới cho mỗi câu lệnh
- `FOR UPDATE`, `UPDATE`: current read, đọc bản mới nhất

### Transaction mở lâu
Một transaction mở lâu, kể cả chỉ đọc, chặn **purge** dọn bản cũ ở mọi bảng. Đo bằng **history list length** (HLL).

| Thời điểm | HLL | Một câu đọc |
| --- | --- | --- |
| Trước | 46 | 0,43 ms |
| Sau 20.000 update, A vẫn mở | 20.001 | 26,8 ms |
| A commit | 0 | |

### InnoDB và PostgreSQL
PostgreSQL không có undo log: mỗi `UPDATE` ghi bản mới ngay trong bảng, bản cũ thành **dead tuple** chờ VACUUM.

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Bản cũ nằm ở | Undo log | Ngay trong bảng |
| Rollback lớn | Rất đắt | Gần như tức thì |
| Dọn dẹp | Purge | VACUUM, bảng phình |

### Ghi nhớ
- Redo: làm lại cái đã commit (durability).
- Undo: huỷ cái chưa commit, dựng bản cũ (atomicity, MVCC).
- SERIALIZABLE ở cả hai đều cần retry cả transaction.
- Kẻ thù chung: transaction mở lâu.
### Điểm phỏng vấn
- Redo log và undo log? → Làm lại đã commit; huỷ chưa commit, dựng bản cũ.
- HLL tăng liên tục? → Tìm transaction già nhất trong `innodb_trx`, đóng nó.
- SERIALIZABLE trên PostgreSQL cần gì? → Vòng retry khi lỗi `40001`.
### Lỗi thường gặp
- Tin RR của InnoDB chặn lost update: đọc-tính-ghi trong app vẫn mất tiền.
- Quyết định từ `SELECT` thường rồi ghi, thay vì đọc `FOR UPDATE`.
- `BEGIN` trên máy dev rồi quên, connection leak trong pool.
::::

## 1. Vấn đề

Một job báo cáo mở transaction, đọc một dòng rồi chờ API ngoài 40 phút. Trong lúc đó bảng `hot` nhận 20.000 `UPDATE`. Câu đọc theo khoá chính từ **0,43 ms lên 26,8 ms**, và history list length từ 46 lên 20.001, dù không ai đổi query nào.

## 2. Ý chính

Bảng là trang hiện tại, undo log là lịch sử chỉnh sửa; còn người đọc bản cũ thì không được xoá lịch sử.

**WAL** (write-ahead logging): commit chỉ cần ghi nối vào redo log tuần tự và fsync; page dữ liệu 16 KB xuống đĩa sau. Khi crash: **làm lại** redo, rồi dùng undo **huỷ** transaction chưa commit.

**Read view** ở REPEATABLE READ tạo ở **câu đọc đầu tiên**, ở READ COMMITTED tạo mỗi câu. `FOR UPDATE`, `UPDATE`, `DELETE` là *current read*: bỏ qua read view, đọc bản mới nhất đã commit và khoá.

Giá trị sẽ ghi lại phải đọc bằng current read, hoặc gói điều kiện vào chính câu `UPDATE`.

### 2.1 Chạy thật khác lý thuyết ở đâu?

| Chỗ khác | MySQL 8.4 (InnoDB) | PostgreSQL 16 |
| --- | --- | --- |
| Lost update ở RR | **không chặn**: mất +50 | báo lỗi `could not serialize access` |
| SERIALIZABLE | đọc thành khoá, dễ **deadlock** | SSI: một bên bị huỷ (`40001`) |

Cả hai đều phải **retry cả transaction**.

### 2.2 Undo log hay phiên bản trong bảng?

| | InnoDB (undo log) | PostgreSQL (tuple trong bảng) |
| --- | --- | --- |
| Bảng | chỉ bản mới nhất | bảng và index **phình** (bloat), cần VACUUM |
| Rollback lớn | **rất đắt**: kill transaction chạy 1 giờ có thể mất cỡ đó | gần như tức thì |

## 3. Trong Java

Tìm transaction mở lâu, thứ chặn purge và VACUUM ở **mọi bảng**:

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

Trong Spring: không gọi HTTP bên trong `@Transactional`; job đọc lâu dùng transaction ngắn theo lô.

::::deep[Bên trong InnoDB: cột ẩn, checkpoint, doublewrite]
- Mỗi dòng có cột ẩn `DB_TRX_ID` (transaction sửa gần nhất) và `DB_ROLL_PTR` (trỏ tới bản ghi undo). Bản ghi undo là **công thức để quay lại** bản trước, như Ctrl+Z, không phải nguyên dòng.
- Read view thấy một bản nếu `DB_TRX_ID` đã commit trước khi read view tạo; không thì đi tiếp về bản cũ hơn. **Purge** dọn bản ghi undo khi không còn read view nào cần.
- **Checkpoint** flush dần page bẩn; khi crash InnoDB đọc redo từ checkpoint cuối. **Doublewrite buffer** chống torn page khi mất điện giữa lúc ghi page; PostgreSQL dùng `full_page_writes`.
- **Group commit**: nhiều transaction commit cùng lúc chia nhau một lần fsync.
::::

## 4. Làm việc với AI

**Giao cho AI:** script dựng hai connection chạy xen kẽ để tái hiện anomaly, dashboard HLL và tuổi transaction.

**Tự kiểm trong code AI viết:**

- [ ] Không có "đọc rồi tính trong app rồi ghi" dựa vào RR để chống lost update.
- [ ] Code ở SERIALIZABLE có vòng retry cả transaction khi gặp deadlock hoặc `40001`.
- [ ] Giá trị sẽ ghi lại được đọc bằng `FOR UPDATE` hoặc nằm trong `WHERE` của `UPDATE`.

## 5. Bài tập

### Bài 1: Đọc hai lần ra hai giá trị

Trong một transaction RR trên MySQL, AI viết: `SELECT balance` (ra 100), gọi API tỉ giá 2 giây, `SELECT balance FOR UPDATE` (ra 150), rồi `UPDATE ... SET balance = 100 + 10`. AI nói "RR bảo đảm đọc lặp lại nên không sao". Sai ở đâu?

::::deep[Lời giải Bài 1]
`SELECT` thường đọc theo read view (bản lúc câu đọc đầu tiên); `FOR UPDATE` là current read, thấy bản mới nhất đã commit (150, do transaction khác cộng 50). Code tính từ 100 nên ghi đè thành 110: **mất +50**, đúng kiểu lost update mà RR của InnoDB không chặn.

Sửa: đọc bằng `FOR UPDATE` ngay từ đầu, hoặc `UPDATE ... SET balance = balance + 10`. Gọi API tỉ giá **trước** khi mở transaction để không giữ khoá 2 giây.
::::

### Bài 2: Cảnh báo HLL

Khi nào nên báo động về history list length, và cảnh báo nào đến trước?

::::deep[Lời giải Bài 2]
Thu `trx_rseg_history_len` mỗi 15 giây (mysqld_exporter có sẵn). Hai cảnh báo:

1. HLL vượt mức nền bình thường nhiều lần, trong 10 phút liền.
2. Tuổi transaction già nhất trong `innodb_trx` vượt ngưỡng (ví dụ 5 phút).

Cảnh báo 2 thường đến trước và chỉ thẳng thủ phạm. Cảnh báo 1 bắt cả trường hợp nhiều transaction vừa vừa chồng lên nhau.
::::

## Tóm tắt

- Redo log lo durability; undo log lo atomicity và bản cũ cho MVCC.
- Read view ở RR tạo ở câu đọc đầu tiên; `FOR UPDATE` đọc bản mới nhất.
- RR của InnoDB không chặn lost update; PostgreSQL báo lỗi để retry.
- InnoDB giữ bản cũ trong undo log, PostgreSQL trong bảng (cần VACUUM).
- Transaction mở lâu, kể cả chỉ đọc, làm chậm cả database.

Đọc thêm: [Transaction gây hại và cách tìm](/posts/transaction-gay-hai-va-cach-tim).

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
