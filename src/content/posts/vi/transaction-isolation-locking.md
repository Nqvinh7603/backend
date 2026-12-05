---
title: "Database: transaction, isolation level và locking"
description: "Vì sao code đúng vẫn sai khi có nhiều request đồng thời: ACID trong InnoDB, isolation level và anomaly (lost update, write skew), lock, gap lock, deadlock, MVCC, SKIP LOCKED và retry đúng cách."
date: 2026-11-17
area: database
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [acid, isolation-level, mvcc, optimistic-locking, deadlock, skip-locked]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · **6. Transaction và locking**

:::summary
```mermaid
flowchart LR
  R["Đọc vào app, tính, ghi lại"] --> L["Lost update"]
  L --> U["UPDATE nguyên tử"]
  L --> P["FOR UPDATE"]
  L --> V["Cột version"]
```

- **Transaction**: thành công hết hoặc không gì xảy ra.
- REPEATABLE READ của MySQL **không** chặn lost update và write skew; PostgreSQL RR báo lỗi để retry.
- Sửa lost update: `SET x = x + ?`, điều kiện trong `WHERE`, `FOR UPDATE`, hoặc cột `version`.
- "Chưa có thì tạo" dựa vào **unique constraint**, không dựa vào `SELECT ... FOR UPDATE`.
- Deadlock là bình thường: khoá theo thứ tự id, retry cả transaction từ ngoài.

**Đọc tiếp nếu:** bạn từng thấy số dư lệch khi hai request chạm cùng một dòng.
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

## 1. Vấn đề

Ví có 100. Hai request nạp 10 và 50 cùng lúc, mỗi bên đọc số dư rồi ghi lại. Kết quả **110 thay vì 160** trên MySQL 8.4 mặc định, không lỗi nào.

## 2. Ý chính

**Transaction** gom nhiều câu lệnh: thành công hết hoặc không gì xảy ra. **Isolation level** (mức cô lập) quyết định bạn thấy bao nhiêu việc dở của transaction khác. Mức mặc định không cứu được kiểu "đọc vào app, tính, ghi lại".

### 2.1 Lỗi nào lọt qua mức mặc định?

| Anomaly (hiện tượng sai) | Là gì | MySQL RR | PostgreSQL RC |
| --- | --- | --- | --- |
| **Dirty read** | đọc dữ liệu chưa commit | chặn | chặn |
| **Non-repeatable read** | đọc lại một dòng ra giá trị khác | chặn | lọt |
| **Phantom read** | đọc lại có thêm dòng mới | chặn với đọc thường | lọt |
| **Lost update** | ghi sau đè ghi trước | **lọt** | lọt (RR thì báo lỗi) |
| **Write skew** | hai bên sửa hai dòng khác nhau, gộp lại phá luật | **lọt** | lọt (chỉ SERIALIZABLE chặn) |

### 2.2 Sửa bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `UPDATE ... SET x = x + ?` (nguyên tử) | DB tự tính được | logic phức tạp trong app |
| Điều kiện trong `WHERE` (`AND stock >= 1`) | trừ kho, đổi trạng thái | |
| `SELECT ... FOR UPDATE` (pessimistic) | xung đột thường xuyên | transaction dài, gọi HTTP bên trong |
| Cột `version` (optimistic) | xung đột hiếm, giữ qua nhiều request | xung đột nhiều: retry liên tục |
| **Unique constraint** | "chưa có thì tạo", idempotency | |

### 2.3 Lock gây sự cố ở đâu?

- InnoDB khoá **mọi bản ghi index nó quét**: `UPDATE` trên cột thiếu index gần như khoá cả bảng.
- Ở RR có thêm **gap lock** (khoá khoảng trống). Hai request `FOR UPDATE` dòng chưa có rồi cùng `INSERT` là deadlock.
- **Deadlock**: InnoDB huỷ cả transaction một bên (lỗi 1213). Phòng bằng khoá theo thứ tự id.
- Transaction mở lâu chặn dọn bản cũ của **MVCC**: bảng phình, query chậm dần.
- Nhiều worker lấy job: `FOR UPDATE SKIP LOCKED` bỏ qua dòng đã bị khoá.

## 3. Trong Java

Retry nằm **ngoài** transaction, vì deadlock đã rollback cả transaction.

```java
// KHÔNG đặt @Transactional ở method này
public void transfer(long from, long to, BigDecimal amount) {
    for (int attempt = 1; ; attempt++) {
        try {
            tx.executeWithoutResult(s -> doTransfer(from, to, amount)); // mỗi lần một transaction mới
            return;
        } catch (ConcurrencyFailureException e) { // deadlock 1213, serialization 40001, optimistic
            if (attempt == 3) throw e;
            sleepQuietly(ThreadLocalRandom.current().nextLong(20, 50L * attempt)); // backoff ngẫu nhiên
        }
    }
}
// doTransfer khoá id nhỏ trước: 200 request hai chiều, total=2000.00
```

JPA có `@Version` và `@Lock(PESSIMISTIC_WRITE)`. Ngôn ngữ khác: vòng retry giống hệt, bắt lỗi 1213 hoặc SQLState `40001`.

::::deep[Bẫy `@Transactional` hay gặp]
- Gọi method `@Transactional` từ method khác **trong cùng class**: không qua proxy, không có transaction.
- Spring chỉ rollback với `RuntimeException`/`Error`; checked exception cần `rollbackFor`.
- Không gọi HTTP hay gửi email trong transaction: giữ lock và connection lâu, và bị gửi lại khi retry.
::::

::::deep[Write skew: hai bác sĩ cùng xin nghỉ]
Ca 7 có hai bác sĩ trực, luật là "luôn còn ít nhất 1 người". Mỗi bên đếm thấy 2 rồi sửa **dòng của mình**: không ai chờ ai, ca 7 còn 0 người. Cách chặn là dồn xung đột về cùng một dòng:

```sql
SELECT id FROM shift WHERE id = 7 FOR UPDATE;  -- khoá dòng "đại diện" cho cả ca
-- rồi mới đếm và UPDATE doctor_shift
```

Trên PostgreSQL còn có thể chạy SERIALIZABLE và retry khi gặp lỗi serialization.
::::

## 4. Làm việc với AI

**Giao cho AI:** test đồng thời bằng Testcontainers, migration thêm index, `version`, unique constraint.

**Tự kiểm trong code AI viết:**

- [ ] Không có "đọc vào app, tính, ghi lại" mà thiếu `FOR UPDATE` hoặc `version`.
- [ ] "Chưa có thì tạo" có unique constraint, không chỉ `findBy...` rồi `save`.
- [ ] Khoá nhiều dòng thì theo thứ tự id; `WHERE` của `UPDATE`/`DELETE` có index.
- [ ] Vòng retry nằm ngoài `@Transactional`, có giới hạn và backoff.

## 5. Bài tập

### Bài 1: Flash sale âm kho

1.000 request mua sản phẩm còn 1 cái. Code AI viết: đọc `stock`, `if (stock > 0)` thì trừ 1. Bán được hơn 1. Sửa.

::::deep[Lời giải Bài 1]
Đẩy điều kiện vào một câu `UPDATE` nguyên tử:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
-- lần 1: 1 dòng; lần 2: 0 dòng = hết hàng
```

Câu `UPDATE` lấy X lock trên dòng nên các request tự xếp hàng, không cần `FOR UPDATE` riêng. Thêm `CHECK (stock >= 0)` làm lưới an toàn cuối.
::::

### Bài 2: Chọn trong hai đề xuất

A chuyển B và B chuyển A cùng lúc thì log có lỗi 1213. AI đề xuất: (A) bắt lỗi rồi chạy lại riêng câu `UPDATE` hỏng; (B) khoá hai tài khoản theo id tăng dần, retry cả transaction từ ngoài. Chọn và giải thích.

::::deep[Lời giải Bài 2]
Chọn **B**. (A) sai: deadlock đã rollback cả transaction, chạy lại riêng câu `UPDATE` là chạy trong một transaction autocommit mới, dữ liệu nửa vời. Spring còn đánh dấu transaction rollback-only, commit cuối ném `UnexpectedRollbackException`.

```sql
SELECT id FROM account WHERE id = LEAST(:from_id, :to_id) FOR UPDATE;
SELECT id FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- kiểm số dư, rồi hai câu UPDATE
```

Hai request ngược chiều cùng xin id nhỏ trước, nên một bên chờ bên kia xong hẳn.
::::

## Tóm tắt

- Isolation level chỉ quyết định bạn thấy gì của người khác.
- MySQL RR không chặn lost update và write skew.
- Sửa lost update: update nguyên tử, điều kiện trong `WHERE`, `FOR UPDATE` hoặc `version`.
- "Chưa có thì tạo" dựa vào unique constraint.
- Retry cả transaction, từ bên ngoài, có giới hạn và backoff.

Đọc thêm: [Lock trong InnoDB](/posts/innodb-lock-va-data-locks).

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
