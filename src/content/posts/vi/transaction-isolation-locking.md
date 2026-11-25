---
title: "Database: transaction, isolation level và locking"
description: "Vì sao code đúng vẫn sai khi có nhiều request đồng thời: ACID trong InnoDB, isolation level và anomaly (lost update, write skew), lock, gap lock, deadlock, MVCC, SKIP LOCKED và retry đúng cách."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [acid, isolation-level, mvcc, optimistic-locking, deadlock, skip-locked]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · **6. Transaction và locking**

Code đúng với một người vẫn sai khi hai request chạm cùng một dòng: bán quá hàng, mất tiền nạp ví, job chạy hai lần. Bài này chỉ cách giữ dữ liệu đúng (update nguyên tử, khoá, version, unique constraint) và retry cho đúng trên MySQL 8.4 (InnoDB), có ghi chú cho PostgreSQL. Nên đọc trước [Index và hiệu năng truy vấn](/posts/database-phan-3): InnoDB khoá **bản ghi trong index**.

:::summary
- REPEATABLE READ của MySQL **không** chặn lost update, write skew; PostgreSQL RR chặn lost update, chỉ SERIALIZABLE (SSI) chặn write skew.
- Sửa lost update: `SET x = x + ?`, điều kiện trong `WHERE`, `FOR UPDATE`, hoặc cột `version`.
- InnoDB khoá mọi bản ghi index nó quét: `UPDATE` thiếu index có thể khoá cả bảng.
- Gap lock ở RR là nguồn deadlock khó hiểu.
- "Nếu chưa có thì tạo" phải dựa vào **unique constraint**, không phải `SELECT ... FOR UPDATE`.
- Bẫy số 1: retry bên trong transaction vô nghĩa; vòng retry nằm ngoài, có giới hạn và backoff.

**Hình dung:** transaction như chuyển khoản: hai tài khoản cùng đổi hoặc không gì đổi. Isolation level quyết định bạn thấy bao nhiêu phần "đang làm dở" của người khác.
:::

::::sheet
### Transaction và ACID
**Transaction** là nhóm thao tác thành công hết hoặc không gì xảy ra, như chuyển khoản: hai tài khoản cùng đổi hoặc không đổi. InnoDB giữ **ACID** như sau.

```mermaid
flowchart TD
  S["START TRANSACTION"] --> U["2 UPDATE: -500000, +500000"]
  U -- "mỗi lần ghi" --> K["Consistency: constraint, FK, logic app"]
  U -- "người khác đọc" --> I["Isolation: lock + MVCC"]
  U --> Q{"Lỗi giữa chừng?"}
  Q -- "có: ROLLBACK" --> A["Atomicity: undo log trả giá trị cũ"]
  Q -- "không: COMMIT" --> D["Durability: fsync redo log (WAL)"]
```

### Isolation level quyết định thấy gì
**Isolation level** quyết định bạn thấy bao nhiêu thay đổi của người khác. Nhưng **lost update** và **write skew** mới hay làm mất tiền, và mỗi DB xử lý khác nhau.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED"] -- "hết dirty read" --> RC["READ COMMITTED: mặc định PostgreSQL"]
  RC -- "đọc lại vẫn cùng giá trị" --> RR["REPEATABLE READ: mặc định MySQL"]
  RR -- "MySQL vẫn lọt" --> L["lost update, write skew"]
  RR -- "Postgres báo lỗi" --> PL["lost update: retry"]
  RR -- "hết phantom" --> SZ["SERIALIZABLE"]
  SZ -- "Postgres SSI chặn" --> W["write skew"]
```

### Lost update xảy ra thế nào
Ví có 100, T1 cộng 10, T2 cộng 50. Mỗi bên **đọc vào ứng dụng rồi ghi lại**, nên kết quả là 110 thay vì 160, kể cả ở MySQL RR.

```mermaid
sequenceDiagram
  participant T1
  participant DB as wallet.balance
  participant T2
  T1->>DB: SELECT balance → 100
  T2->>DB: SELECT balance → 100
  T2->>DB: UPDATE balance = 100 + 50
  T2->>DB: COMMIT → 150
  T1->>DB: UPDATE balance = 100 + 10
  T1->>DB: COMMIT → 110
  Note over DB: đúng ra 160, mất 50 của T2
```

### Bốn cách sửa lost update
Để DB tự đọc-sửa-ghi, khoá ngay khi đọc (**pessimistic**), hoặc kiểm tra cột version (**optimistic**, hợp khi xung đột hiếm).

```sql
-- 1. Nguyên tử: 100 + 10 + 50 = 160, không mất
UPDATE wallet SET balance = balance + 10 WHERE id = 1;
-- 2. Điều kiện trong WHERE: 0 dòng = hết hàng
UPDATE product SET stock = stock - 1
 WHERE id = ? AND stock >= 1;
-- 3. Pessimistic: bên kia chờ đến khi COMMIT
SELECT balance FROM wallet WHERE id = 1 FOR UPDATE;
-- 4. Optimistic: 0 dòng = đọc lại rồi thử lại
UPDATE wallet SET balance = ?, version = version + 1
 WHERE id = 1 AND version = ?;
```

### Write skew và cách chặn
Hai bên đọc cùng dữ liệu nhưng sửa **hai dòng khác nhau**, nên không có xung đột nào. Chặn bằng `FOR UPDATE` các dòng đã đọc, hoặc khoá một dòng **đại diện** (`shift`).

```mermaid
sequenceDiagram
  participant A as Bác sĩ A
  participant DB as doctor_shift, ca 7
  participant B as Bác sĩ B
  A->>DB: đếm on_call = TRUE → 2
  B->>DB: đếm on_call = TRUE → 2
  A->>DB: UPDATE dòng của A: on_call = FALSE
  B->>DB: UPDATE dòng của B: on_call = FALSE
  A->>DB: COMMIT
  B->>DB: COMMIT
  Note over DB: không ai chờ ai, ca 7 còn 0 người
```

### Lock, deadlock và retry
InnoDB khoá **bản ghi index** nó quét. **Deadlock** là vòng chờ giữa hai transaction; InnoDB rollback **cả transaction** của một bên (lỗi 1213).

```mermaid
sequenceDiagram
  participant T1 as T1 (A chuyển B)
  participant DB as InnoDB
  participant T2 as T2 (B chuyển A)
  T1->>DB: khoá tài khoản A
  T2->>DB: khoá tài khoản B
  T1->>DB: xin khoá B, chờ T2
  T2->>DB: xin khoá A, chờ T1
  DB-->>T2: lỗi 1213, rollback cả transaction
  Note over DB: phòng: luôn khoá id nhỏ trước
```

```java
for (int attempt = 1; ; attempt++) { // ngoài tx
  try { // mỗi lần thử là một transaction mới
    tx.executeWithoutResult(s -> doTransfer()); return;
  } catch (ConcurrencyFailureException e) { // 1213
    if (attempt == 3) throw e;
    sleep(random(20, 50L * attempt)); // backoff
  }
}
```

### Ghi nhớ
- Undo log lo atomicity, redo log lo durability, lock + MVCC lo isolation.
- MySQL RR không chặn lost update lẫn write skew.
- "Nếu chưa có thì tạo" phải dựa vào unique constraint.
- Retry cả transaction, từ bên ngoài, có giới hạn và backoff.
### Điểm phỏng vấn
- MySQL RR có chống lost update không? → Không; Postgres RR báo lỗi để retry.
- Optimistic hay pessimistic? → Xung đột hiếm dùng version, thường xuyên dùng `FOR UPDATE`.
- Vì sao retry phải nằm ngoài transaction? → Deadlock đã rollback cả transaction, phải chạy lại từ đầu.
### Lỗi thường gặp
- `FOR UPDATE` dòng chưa có rồi `INSERT`: gap lock làm hai request deadlock.
- `UPDATE` trên cột không có index: khoá mọi dòng đã quét, gần như cả bảng.
- Gọi method `@Transactional` trong cùng class: không qua proxy, không có transaction.
::::

::::lab
**Nhiệm vụ:** Viết `POST /transfers` cho MiniWallet (Phase 1, `wallet-service`, PostgreSQL), bắn request đồng thời để thấy lost update, rồi sửa bằng pessimistic và optimistic lock.

**Tự viết:** `TransferService.transfer`, test đồng thời, vòng retry · **Được nhờ agent:** `pom.xml`, Flyway `V1`, entity, Testcontainers.

1. Viết `transfer` `@Transactional`: `findById` hai account, set số dư mới, lưu `transfer` và hai `ledger_entry`; chưa có `@Version`.
2. Viết test: A, B mỗi bên 1000; 16 luồng bắn 100 request A→B, mỗi lần 10; in số dư, tổng, ledger.
3. Chạy: 100 request đều `201` nhưng tổng khác 2000 (mỗi lần một khác).
4. Sửa cách 1: đọc bằng `@Lock(PESSIMISTIC_WRITE)`, id nhỏ trước; thêm 100 request B→A: tổng đúng 2000.
5. Sửa cách 2: bỏ `@Lock`, thêm `@Version`, đặt vòng retry 5 lần ngoài transaction bằng `TransactionTemplate`; hết lượt trả `409`.
6. Chạy lại, in số retry và `409`: tổng vẫn 2000.

### Kết quả phải thấy
```text
naive        http={201=100}  A=890.00 B=1130.00 total=2020.00  transfers=100 ledger: A-1000.00 B+1000.00
pessimistic  http={201=200}  A=1000.00 B=1000.00 total=2000.00  transfers=200 ledger: A+0.00 B+0.00
optimistic   http={201=171, 409=29}  A=1010.00 B=990.00 total=2000.00  transfers=171 ledger: A+10.00 B-10.00
             retries=316, gave up after 5 attempts (409)=29
```

### Thử phá
Ở bản pessimistic, khoá người gửi trước rồi bắn lại 200 request hai chiều: PostgreSQL báo `deadlock detected`; mình đo được 12 request `201`, 188 request `409`, mất 133 giây.

### Agent hỏi lại bạn
- READ COMMITTED vì sao vẫn mất cập nhật?
- Vì sao vòng retry nằm ngoài `@Transactional`?
- Optimistic bỏ cuộc 29 request; khi nào vẫn chọn nó?
::::

## 1. Transaction và ACID

**Ý chính:** thành công hết hoặc không gì xảy ra; InnoDB giữ ACID bằng undo log, redo log, lock và MVCC.

```sql
START TRANSACTION;
UPDATE account SET balance = balance - 500000 WHERE id = 1;
UPDATE account SET balance = balance + 500000 WHERE id = 2;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (1, 2, 500000);
COMMIT;   -- hoặc ROLLBACK nếu có lỗi
```

| Tính chất | Ý nghĩa | InnoDB làm thế nào |
| --- | --- | --- |
| **Atomicity** | Tất cả hoặc không gì cả | **Undo log** lưu giá trị cũ để rollback |
| **Consistency** | Hợp lệ sang hợp lệ | Constraint, FK, logic ứng dụng |
| **Isolation** | Không thấy việc dở dang của nhau | Lock + MVCC |
| **Durability** | Đã commit thì không mất khi crash | **Redo log** (WAL) được fsync khi commit |

:::tradeoff[`innodb_flush_log_at_trx_commit`: an toàn hay tốc độ commit]{level=senior}
`1` (mặc định) fsync mỗi commit; `2` hoặc `0` nhanh hơn nhưng có thể mất khoảng 1 giây giao dịch khi crash.
:::

:::pitfall[`@Transactional` bị bỏ qua khi gọi từ method trong cùng class]{level=mid}
Self-invocation không qua proxy nên không có transaction.
:::

::::deep[ACID và các bẫy khác của `@Transactional`]
- WAL: ghi log trước rồi mới ghi page dữ liệu. Isolation tuỳ isolation level. Crash ở đây là hệ điều hành hoặc máy crash. Postgres có `synchronous_commit` với ý tương tự.
- `@Transactional` chạy qua proxy: gọi method `@Transactional` từ method khác **trong cùng class** thì không qua proxy.
- Mặc định Spring chỉ rollback với `RuntimeException`/`Error`; checked exception cần khai `rollbackFor`.
- Đừng gọi HTTP sang service khác trong transaction: transaction kéo dài giữ lock và giữ connection trong pool.
::::

## 2. Isolation level và các anomaly

**Ý chính:** chuẩn SQL chỉ nói ba anomaly đọc; lost update và write skew mới hay làm mất tiền, mỗi DB xử lý một kiểu.

| Anomaly | Mô tả |
| --- | --- |
| **Dirty read** | Đọc dữ liệu **chưa commit** (rồi nó rollback). |
| **Non-repeatable read** | Đọc một dòng hai lần ra hai giá trị. |
| **Phantom read** | Cùng điều kiện, lần sau có **dòng mới**. |
| **Lost update** | Hai bên đọc rồi ghi theo giá trị đã đọc; ghi sau đè ghi trước. |
| **Write skew** | Hai bên đọc cùng tập, ghi vào **dòng khác nhau**, gộp lại phá ràng buộc. |

| Level | Dirty read | Non-repeatable | Phantom |
| --- | --- | --- | --- |
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Không | Có thể | Có thể |
| REPEATABLE READ | Không | Không | Có thể (theo chuẩn) |
| SERIALIZABLE | Không | Không | Không |

:::pitfall[REPEATABLE READ của InnoDB không chống lost update và write skew]{level=senior}
MySQL mặc định RR nhưng không phát hiện lost update; PostgreSQL RR báo lỗi để retry.
:::

::::deep[RR trên InnoDB, PostgreSQL và Oracle]
- Anomaly là hiện tượng sai khi hai transaction chạy chen nhau. Ví dụ write skew: hai bác sĩ cùng xin nghỉ khi "luôn phải có ít nhất 1 người trực".
- **MySQL InnoDB mặc định REPEATABLE READ.** Đọc thường (consistent read) dùng snapshot tạo ở lần đọc đầu tiên, nên không thấy phantom. Đọc có khoá (`FOR UPDATE`, `UPDATE`, `DELETE`) đọc **bản mới nhất** và dùng **next-key lock** (khoá dòng + khoảng trống trước nó) để chặn insert phantom. Nhưng RR **không phát hiện lost update** và **không chống write skew**.
- **PostgreSQL mặc định READ COMMITTED.** RR của Postgres là snapshot isolation thật: hai transaction cùng sửa một dòng thì bên thứ hai lỗi `could not serialize access due to concurrent update` và phải retry.
- Oracle không có READ UNCOMMITTED và REPEATABLE READ.
::::

### Lost update: ví dụ thật

**Ý chính:** đọc vào app, tính, ghi lại là mất cập nhật, kể cả ở MySQL RR.

MySQL 8.4 (RR): ví có 100, T1 cộng 10, T2 cộng 50, mỗi bên đọc rồi ghi lại.

```mermaid
sequenceDiagram
  participant T1
  participant DB as wallet.balance
  participant T2
  T1->>DB: SELECT balance (100)
  T2->>DB: SELECT balance (100)
  T2->>DB: UPDATE balance = 100 + 50
  T2->>DB: COMMIT (150)
  T1->>DB: UPDATE balance = 100 + 10
  T1->>DB: COMMIT (110, mất 50 của T2)
```

Ra **110** thay vì 160. Bốn cách sửa:

```sql
-- 1. Cập nhật nguyên tử: để DB tự đọc-sửa-ghi trên bản mới nhất
UPDATE wallet SET balance = balance + 10 WHERE id = 1;

-- 2. Có điều kiện nghiệp vụ: trừ kho chỉ khi còn hàng
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock >= 1;
-- affected rows = 0 nghĩa là hết hàng

-- 3. Khoá bi quan (pessimistic): khoá dòng ngay khi đọc
START TRANSACTION;
SELECT balance FROM wallet WHERE id = 1 FOR UPDATE;
UPDATE wallet SET balance = ? WHERE id = 1;
COMMIT;

-- 4. Khoá lạc quan (optimistic): cột version
UPDATE wallet SET balance = ?, version = version + 1
WHERE id = 1 AND version = ?;
-- affected rows = 0 nghĩa là có người sửa trước, đọc lại rồi thử lại
```

:::tradeoff[Optimistic locking và pessimistic locking]{level=senior}
| | Optimistic | Pessimistic |
| --- | --- | --- |
| Phù hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, mỗi lần thử lại tốn kém |
| Chi phí | Retry khi xung đột | Giữ lock, giảm throughput, có thể deadlock |
| Giữ được qua nhiều request | Có (version gửi về client) | Không (lock chỉ sống trong transaction) |
:::

::::deep[Optimistic và pessimistic trong JPA/Hibernate]
Optimistic: cột `version` (`UPDATE ... WHERE id = ? AND version = ?`). Pessimistic: `SELECT ... FOR UPDATE`. JPA/Hibernate có `@Version` (ném `OptimisticLockException`) và `@Lock(LockModeType.PESSIMISTIC_WRITE)`.
::::

### Write skew: ví dụ và cách chặn

**Ý chính:** hai bên sửa hai dòng khác nhau nên không có xung đột; phải dồn về cùng một dòng.

Ca 7 có hai bác sĩ trực, cả hai cùng xin nghỉ; mỗi bên đếm thấy 2 người rồi sửa **dòng của mình**. RR của cả hai DB cho qua, ca 7 không còn ai.

```sql
-- Cách 1: khoá chính những dòng đã đọc để ra quyết định
START TRANSACTION;
SELECT doctor_id FROM doctor_shift
WHERE shift_id = 7 AND on_call = TRUE
FOR UPDATE;                         -- transaction thứ hai phải chờ ở đây
-- ứng dụng đếm: còn >= 2 người thì mới cho nghỉ
UPDATE doctor_shift SET on_call = FALSE WHERE shift_id = 7 AND doctor_id = 42;
COMMIT;

-- Cách 2: khoá một dòng "đại diện" cho cả nhóm (materialize the conflict)
START TRANSACTION;
SELECT id FROM shift WHERE id = 7 FOR UPDATE;
-- ... đọc, kiểm tra, ghi như trên
COMMIT;
```

::::deep[Chi tiết khi chặn write skew]
- Cách 2 cần khi dòng cần khoá có thể **chưa tồn tại** (ví dụ "không đặt hai lịch chồng giờ").
- Không viết `SELECT COUNT(*) ... FOR UPDATE`: MySQL chấp nhận, nhưng PostgreSQL báo lỗi vì không cho `FOR UPDATE` đi cùng hàm tổng hợp.
- Không khoá được dòng chưa có, nên phải khoá dòng đại diện.
- Trên Postgres còn có thể chạy SERIALIZABLE và retry khi gặp lỗi serialization.
::::

### Chọn isolation level trong thực tế

**Ý chính:** nhiều hệ thống MySQL chuyển sang READ COMMITTED để bớt gap lock, nhưng level nào cũng không thay được update nguyên tử, khoá hay version.

::::deep[So sánh chi tiết READ COMMITTED và REPEATABLE READ trên MySQL]
:::tradeoff[READ COMMITTED hay REPEATABLE READ cho MySQL]{level=senior}
- **REPEATABLE READ:** một snapshot cho cả transaction, báo cáo nhiều câu `SELECT` thấy dữ liệu nhất quán. Đổi lại, đọc có khoá dùng next-key/gap lock, dễ chờ lock và deadlock khi nhiều transaction insert vào cùng một khoảng.
- **READ COMMITTED:** mỗi câu một snapshot mới, gần như không có gap lock, và InnoDB nhả lock trên dòng đã quét mà không khớp `WHERE`. Ít deadlock, ghi nhanh hơn. Đổi lại, hai câu đọc trong một transaction có thể khác nhau, và binlog phải ở dạng `ROW` (mặc định từ MySQL 5.7.7).

Cả hai đều **không** chống lost update hay write skew. PostgreSQL mặc định đã là READ COMMITTED.
:::
::::

## 3. Locking và MVCC

**Ý chính:** ghi thì khoá, đọc thường đọc phiên bản cũ (MVCC); sự cố hay do khoá quá nhiều, quá lâu hoặc retry sai chỗ.

### 3.1. Các loại lock trong InnoDB

**Ý chính:** InnoDB khoá bản ghi trong index; ở RR còn khoá khoảng trống giữa các bản ghi.

| Lock | Lấy khi | Ghi chú |
| --- | --- | --- |
| **Shared (S)** | `SELECT ... FOR SHARE` | Mức dòng |
| **Exclusive (X)** | `FOR UPDATE`, `UPDATE`, `DELETE` | Mức dòng |
| **Gap lock** / **next-key lock** | Đọc có khoá ở RR | Next-key = record + gap trước nó |
| **Metadata lock (MDL)** | `ALTER TABLE` | Chờ mọi transaction đang dùng bảng |

:::pitfall[`UPDATE` trên cột không có index có thể khoá cả bảng]{level=senior}
`UPDATE ... WHERE note = 'x'` không có index phải quét và **khoá mọi dòng đã quét** (ở RR).
:::

::::deep[Gap lock, MDL và cách xem từng câu khoá gì]
- Gap lock có ở RR để chống phantom, gần như không dùng ở READ COMMITTED.
- MDL: một transaction quên commit + một lệnh `ALTER` = mọi query sau xếp hàng chờ, sự cố production kinh điển.
- Muốn thấy chính xác từng câu khoá gì (record, gap, next-key, insert intention, intention lock, AUTO-INC) ở RR và RC, bài [Lock trong InnoDB](/posts/innodb-lock-va-data-locks) đọc `performance_schema.data_locks` cho từng trường hợp trên MySQL 8.4.
::::

### 3.2. `SKIP LOCKED` và `NOWAIT`

**Ý chính:** `FOR UPDATE SKIP LOCKED` cho nhiều worker lấy việc không chờ nhau; `NOWAIT` báo lỗi ngay thay vì chờ.

Job queue trong database (MySQL 8+, Postgres 9.5+):

```sql
START TRANSACTION;
SELECT id FROM job
WHERE status = 'READY' AND run_at <= NOW()
ORDER BY run_at
LIMIT 10
FOR UPDATE SKIP LOCKED;     -- worker khác đã khoá dòng nào thì bỏ qua dòng đó
UPDATE job SET status = 'RUNNING' WHERE id IN (...);
COMMIT;
```

::::deep[Job queue trong database hay message broker]
Bản đầy đủ nằm ở mục "Database làm queue" của bài [Message broker và cách chọn broker](/posts/message-broker-va-cach-chon): thêm lease `locked_until` cho worker chết giữa chừng, job dọn việc quá hạn, partial index chỉ trên dòng còn chờ.

:::tradeoff[Job queue trong database (`SKIP LOCKED`) hay message broker]{level=senior}
Bảng `job` + `SKIP LOCKED` đủ cho hàng chục đến vài trăm job mỗi giây. Ưu điểm lớn: tạo job **trong cùng transaction** với dữ liệu nghiệp vụ (đặt đơn và tạo job gửi email cùng commit hoặc cùng rollback), không thêm hạ tầng. Cái giá: mọi worker poll database, bảng job phình nếu không dọn, khó fan-out một sự kiện cho nhiều consumer.

Message broker (Kafka, RabbitMQ) hợp khi throughput cao, nhiều consumer độc lập, hoặc cần giữ lại luồng sự kiện. Cái giá: thêm một hệ thống phải vận hành, và mất tính nguyên tử với database. Muốn vừa ghi DB vừa phát sự kiện an toàn thì cần **transactional outbox**: ghi sự kiện vào bảng outbox trong cùng transaction, một tiến trình khác đẩy sang broker.
:::
::::

### 3.3. Deadlock

**Ý chính:** vòng chờ (T1 giữ A chờ B, T2 giữ B chờ A); InnoDB rollback một bên với lỗi 1213, bạn làm nó hiếm và retry.

| # | Cách phòng |
| --- | --- |
| 1 | **Khoá theo thứ tự nhất quán** (chuyển tiền: id nhỏ trước) |
| 2 | Transaction **ngắn**, không gọi mạng bên trong |
| 3 | Có index cho `WHERE` của `UPDATE`/`DELETE` để khoá ít dòng |
| 4 | **Retry** có giới hạn; xem lần gần nhất bằng `SHOW ENGINE INNODB STATUS` |

::::deep[Deadlock trong bài toán đặt vé]
Deadlock là chuyện bình thường của hệ thống đồng thời, không phải bug loại bỏ được tuyệt đối. Bài [Đặt vé máy bay: giữ ghế khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) áp các ý này vào bài toán thật:
- deadlock khi khoá ghế theo thứ tự khách bấm (sửa bằng `ORDER BY` cố định);
- bẫy `SKIP LOCKED` báo hết ghế khi vẫn còn ghế;
- conditional update cho bộ đếm ghế không cần khoá trước.
::::

### 3.4. MVCC: đọc không chặn ghi

**Ý chính:** giữ nhiều phiên bản để người đọc không chờ người ghi; bản cũ chỉ dọn khi không snapshot nào cần.

| DB | Bản cũ nằm ở | Dọn bằng |
| --- | --- | --- |
| InnoDB | Dựng lại từ **undo log**; mỗi consistent read có **read view** | Purge |
| PostgreSQL | **Bản sao dòng mới** trong heap, bản cũ đánh dấu `xmax` | `VACUUM` |

:::pitfall[Transaction chạy lâu làm undo log hoặc dead tuple phình to]{level=senior}
Snapshot cũ chặn dọn undo log hoặc dead tuple: bảng phình, mọi query chậm dần.
:::

::::deep[Read view, history list length và bài liên quan]
- MVCC = Multi-Version Concurrency Control. InnoDB: bản mới nhất nằm trong clustered index; bản cũ dựng lại theo chuỗi con trỏ. Read view là danh sách transaction đang chạy, dùng để chọn phiên bản thấy được. RC tạo read view mới cho **mỗi câu lệnh**, RR tạo **một lần** cho cả transaction.
- PostgreSQL: heap là vùng chứa dòng của bảng; mỗi `UPDATE` tạo bản sao mới.
- MySQL theo dõi qua *history list length*. Batch job mở transaction 2 tiếng, hay phiên console `BEGIN` rồi đi ăn trưa, đều gây chuyện này.
- Bên trong MVCC (undo log, read view, purge, số đo history list length) và so sánh với PostgreSQL ở bài [Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log). Cách tìm và sửa transaction mở quá lâu ở bài [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).
::::

### 3.5. Check-then-insert và gap lock

**Ý chính:** "chưa có thì tạo" kèm `FOR UPDATE` không chặn trùng mà còn gây deadlock; dùng **unique constraint**.

```sql
START TRANSACTION;
SELECT * FROM wallet WHERE user_id = 42 FOR UPDATE;   -- chưa có dòng nào
-- ứng dụng thấy rỗng nên insert
INSERT INTO wallet (user_id, balance) VALUES (42, 0);
COMMIT;
```

:::pitfall[`SELECT ... FOR UPDATE` trên dòng chưa tồn tại gây deadlock khi hai request cùng insert]{level=senior}
Hai gap lock không xung đột nên cả hai qua bước kiểm tra, rồi `INSERT` chặn nhau: lỗi 1213. Dùng `INSERT ... ON DUPLICATE KEY UPDATE`, `INSERT IGNORE`, `INSERT ... ON CONFLICT DO NOTHING` hoặc bắt lỗi duplicate key.
:::

::::deep[Vì sao gap lock gây deadlock, và unique constraint với idempotency]
- Ở RR, `FOR UPDATE` không tìm thấy dòng nào sẽ lấy **gap lock** trên khoảng dòng đó lẽ ra nằm. Gap lock của hai transaction **không xung đột nhau**. Mỗi bên `INSERT` phải xin *insert intention lock* trên đúng khoảng đó, bị gap lock bên kia chặn: vòng chờ, InnoDB rollback một bên.
- MySQL: `INSERT IGNORE` hay `ON DUPLICATE KEY UPDATE` rồi xem affected rows; `ON CONFLICT DO NOTHING` là của Postgres.
- Unique constraint còn là nền của idempotency. Bài [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan) giải thích vì sao lock (kể cả `FOR UPDATE` hay Redis lock) không phải idempotency: lock chặn chạy song song, không chặn retry tới sau khi lần đầu đã xong. Bài đó cũng đo được: ở PostgreSQL, `INSERT ... ON CONFLICT DO NOTHING` thứ hai **chờ** transaction đang giữ cùng key commit hoặc rollback rồi mới trả kết quả.
::::

### 3.6. Retry đúng cách

**Ý chính:** deadlock, lock wait timeout, lỗi serialization là bình thường; retry **cả transaction**.

```java
@Service
public class TransferService {
    private final TransactionTemplate tx;
    private final AccountRepository accounts;

    public TransferService(TransactionTemplate tx, AccountRepository accounts) {
        this.tx = tx;
        this.accounts = accounts;
    }

    // KHÔNG đặt @Transactional ở đây: mỗi lần thử phải là một transaction mới
    public void transfer(long from, long to, BigDecimal amount) {
        for (int attempt = 1; ; attempt++) {
            try {
                tx.executeWithoutResult(status -> doTransfer(from, to, amount));
                return;
            } catch (ConcurrencyFailureException e) {   // deadlock, lock timeout, serialization, optimistic
                if (attempt == 3) throw e;
                sleepQuietly(ThreadLocalRandom.current().nextLong(20, 50L * attempt));
            }
        }
    }

    private void doTransfer(long from, long to, BigDecimal amount) {
        // khoá theo thứ tự id tăng dần, xem bài tập 3
    }

    private static void sleepQuietly(long millis) {
        try { Thread.sleep(millis); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
    }
}
```

:::pitfall[Retry bên trong cùng một transaction sau deadlock là vô nghĩa]{level=senior}
Deadlock rollback **cả transaction**; vòng retry nằm **ngoài**, có giới hạn và backoff ngẫu nhiên.
:::

::::deep[Vì sao retry trong transaction hỏng, và `@Retryable`]
- Spring dịch deadlock MySQL (1213) và lỗi serialization Postgres (SQLState `40001`) thành lớp con của `ConcurrencyFailureException`, nên bắt lớp cha là đủ. `@Retryable` (Spring Retry) cũng được, miễn nằm **bên ngoài** proxy transaction.
- Nạn nhân deadlock (1213) bị rollback cả transaction, không chỉ câu vừa lỗi. Chạy lại riêng câu `UPDATE` sẽ chạy trong một transaction autocommit mới, mất hết thay đổi trước đó, dữ liệu nửa vời. Với Spring, transaction đã bị đánh dấu rollback-only, nên commit cuối ném `UnexpectedRollbackException`.
- Thao tác bên trong phải chạy lại an toàn: đừng gửi email hay gọi API bên ngoài trong transaction có thể bị retry.
- Bài [Code review: hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) chỉ ra các lỗi này trong một PR thật: luồng đặt phòng Spring Boot gửi email và phát event ngay trong transaction.
::::

### 3.7. Advisory lock: khoá theo tên

**Ý chính:** cần khoá một "việc" chứ không phải dòng thì dùng advisory lock theo tên, ví dụ job đối soát 2 giờ sáng.

::::deep[Advisory lock trong MySQL và PostgreSQL]
Ví dụ khác: chỉ một request tạo báo cáo cho khách 42.

:::til[Database có sẵn advisory lock để khoá theo tên, không cần bảng]{level=senior}
- MySQL: `GET_LOCK('report:42', 5)` (chờ tối đa 5 giây, trả 1 nếu lấy được) và `RELEASE_LOCK('report:42')`. Lock gắn với **session/connection**, không với transaction: commit không nhả nó. Với connection pool, quên `RELEASE_LOCK` thì lock sống tới khi connection bị đóng.
- PostgreSQL: `pg_advisory_xact_lock(key)` tự nhả khi transaction kết thúc, an toàn hơn với pool; `pg_try_advisory_lock` để thử không chờ.
- ShedLock dùng ý tương tự (bằng một bảng lock) để `@Scheduled` chỉ chạy trên một instance.
:::

Khi việc cần khoá không nằm trong transaction DB (gọi API ngoài, job trên nhiều pod), người ta hay nghĩ tới Redis lock. Mục "Khi nào không cần Redis lock" của bài [Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review) so Redis lock với các cơ chế của database: câu lệnh có điều kiện, optimistic lock, `FOR UPDATE`, advisory lock, và chỉ ra lúc nào mới thật sự cần Redis.
::::

## Bài tập

### Bài 1: Bán hàng flash sale không bị âm kho

**Đề:** 1.000 request đồng thời mua sản phẩm còn 1 cái. Code hiện tại: đọc `stock`, `if (stock > 0)` thì `UPDATE stock = stock - 1`. Kết quả bán được nhiều hơn 1. Sửa.

::::deep[Lời giải bài 1]
Bỏ check-then-act ở ứng dụng, đẩy điều kiện vào câu `UPDATE` nguyên tử:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
```

Chạy thử: lần mua thứ nhất affected rows = 1, lần thứ hai = 0. Trong Java, `int updated = repo.decrementStock(id)`; `updated == 0` thì trả "hết hàng". Câu `UPDATE` lấy X lock trên dòng nên các request tuần tự hoá ngay trên dòng đó, không cần `SELECT ... FOR UPDATE` riêng. Thêm `CHECK (stock >= 0)` làm lưới an toàn cuối. Ở quy mô rất lớn, một dòng "nóng" thành nút thắt; khi đó mới cần Redis `DECR` hoặc chia kho thành nhiều dòng (bucket).

Cùng mẹo update có điều kiện còn làm handler idempotent. Trong case study tự huỷ chuyến xe ở [Redis: chọn cấu trúc dữ liệu](/posts/redis-cau-truc-du-lieu-thuc-te), lệnh huỷ là `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`. Worker chạy trùng hay tranh với tài xế vừa nhận chuyến chỉ nhận về 0 dòng.
::::

### Bài 2: Job queue nhiều worker

**Đề:** 5 instance cùng xử lý bảng `job`, đôi khi một job bị chạy hai lần. Sửa.

::::deep[Lời giải bài 2]
Mỗi worker lấy job bằng `SELECT ... FOR UPDATE SKIP LOCKED` rồi đổi trạng thái sang `RUNNING` trong cùng transaction (mục 3.2). Cần index `(status, run_at)`. Thêm `locked_until`/`heartbeat` để job của worker chết giữa chừng được nhận lại, và làm handler **idempotent**, vì "exactly once" không có thật khi có crash.
::::

### Bài 3: Chuyển tiền không deadlock

**Đề:** API chuyển tiền giữa hai tài khoản. Khi A chuyển cho B và B chuyển cho A cùng lúc, log thỉnh thoảng có lỗi deadlock 1213. Sửa sao cho không deadlock và không bao giờ âm số dư.

::::deep[Lời giải bài 3]
Deadlock vì request 1 khoá A rồi chờ B, request 2 khoá B rồi chờ A. Luôn khoá theo **thứ tự id tăng dần**, bất kể chiều chuyển:

```sql
START TRANSACTION;
SELECT id, balance FROM account WHERE id = LEAST(:from_id, :to_id)    FOR UPDATE;
SELECT id, balance FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- ứng dụng kiểm tra balance của :from_id >= :amount, không đủ thì ROLLBACK
UPDATE account SET balance = balance - :amount WHERE id = :from_id;
UPDATE account SET balance = balance + :amount WHERE id = :to_id;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (:from_id, :to_id, :amount);
COMMIT;
```

- Hai request ngược chiều cùng xin lock tài khoản id nhỏ trước, nên một bên chờ bên kia xong hẳn, không còn vòng chờ.
- Thêm `CHECK (balance >= 0)` làm lưới an toàn.
- Vẫn giữ vòng retry ở mục 3.6, vì deadlock còn có thể đến từ chỗ khác (gap lock, index phụ).
- `from_id = to_id` thì từ chối ngay ở ứng dụng. Client nên gửi kèm idempotency key để bấm hai lần không chuyển hai lần.
::::

## Ghi nhớ

- [ ] Giải thích vì sao MySQL REPEATABLE READ vẫn mất cập nhật, còn PostgreSQL RR thì báo lỗi.
- [ ] Kể được bốn cách sửa lost update; biết khi nào optimistic, khi nào pessimistic.
- [ ] Giải thích write skew và hai cách biến nó thành xung đột trên cùng một dòng.
- [ ] Biết `UPDATE` thiếu index khoá cả bảng, và gap lock gây deadlock ở RR.
- [ ] Biết vì sao `FOR UPDATE` trên dòng chưa tồn tại gây deadlock, và unique constraint thay thế nó.
- [ ] Viết vòng retry đúng chỗ: ngoài transaction, có giới hạn, có backoff.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| isolation level | /ˌaɪsəˈleɪʃn ˈlevl/ | mức cô lập | "Postgres defaults to READ COMMITTED, while MySQL defaults to REPEATABLE READ." |
| lost update | /lɒst ˈʌpdeɪt/ | mất cập nhật | "A read-modify-write in application code caused a lost update." |
| write skew | /raɪt skjuː/ | lệch ghi | "Snapshot isolation doesn't prevent write skew; you need SERIALIZABLE or explicit locks." |
| deadlock | /ˈdedlɒk/ | khoá chết | "We avoid deadlocks by always locking accounts in ascending id order." |
| pessimistic locking | /ˌpesɪˈmɪstɪk ˈlɒkɪŋ/ | khoá bi quan | "Pessimistic locking makes sense when conflicts are frequent." |
| optimistic locking | /ˌɒptɪˈmɪstɪk ˈlɒkɪŋ/ | khoá lạc quan | "With optimistic locking, a version column detects concurrent changes." |
| dirty read | /ˈdɜːti riːd/ | đọc dữ liệu chưa commit | "READ COMMITTED already rules out dirty reads." |
| gap lock | /ɡæp lɒk/ | khoá khoảng trống giữa các bản ghi index | "The deadlock came from gap locks taken by two locking reads on a missing row." |
| serialization failure | /ˌsɪəriəlaɪˈzeɪʃn ˈfeɪljə/ | lỗi do DB không xếp được các transaction thành thứ tự tuần tự | "On a serialization failure we retry the whole transaction." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần cùng kết quả | "Job handlers must be idempotent because retries will happen." |
| bloat | /bləʊt/ | phình to | "Long-running transactions cause table bloat in Postgres." |
