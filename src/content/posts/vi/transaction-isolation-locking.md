---
title: "Database: transaction, isolation level và locking"
description: "Ví có 100, nạp 10 và 50 cùng lúc, số dư cuối là 110 mà không có lỗi nào. Vì sao transaction không cứu được chỗ này, MySQL và PostgreSQL xử lý khác nhau ra sao, và sửa lost update, write skew, deadlock thế nào."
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
Transaction bảo đảm các bước cùng thành công hoặc cùng bị huỷ, nhưng không bắt người khác chờ bạn đọc xong rồi ghi. Số dư hay tồn kho thì để database tự cộng trừ trong một câu `UPDATE`, hoặc khoá dòng ngay lúc đọc. Việc "chưa có thì tạo" phải dựa vào unique constraint. Gặp deadlock thì chạy lại cả transaction, từ bên ngoài.
:::

::::sheet
### Transaction và ACID
**Transaction** là nhóm thao tác cùng thành công hoặc cùng bị huỷ, ví dụ hai lần đổi số dư khi chuyển khoản. Sơ đồ dưới là cách InnoDB bảo đảm ACID.

```mermaid
flowchart TD
  S["START TRANSACTION"] --> U["2 UPDATE: -500000, +500000"]
  U -- "mỗi lần ghi" --> K["Consistency: constraint, FK, logic app"]
  U -- "người khác đọc" --> I["Isolation: lock + MVCC"]
  U --> Q{"Lỗi giữa chừng?"}
  Q -- "có: ROLLBACK" --> A["Atomicity: undo log trả giá trị cũ"]
  Q -- "không: COMMIT" --> D["Durability: fsync redo log (WAL)"]
```

### Isolation level chặn lỗi nào ở PostgreSQL và MySQL
**Isolation level** quyết định transaction thấy thay đổi của transaction khác tới đâu. Lost update và write skew hay làm sai số tiền, và mỗi database xử lý một kiểu.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED"] -- "hết dirty read" --> RC["READ COMMITTED: mặc định PostgreSQL"]
  RC -- "đọc lại vẫn cùng giá trị" --> RR["REPEATABLE READ: mặc định MySQL"]
  RR -- "MySQL vẫn lọt" --> L["lost update, write skew"]
  RR -- "Postgres báo lỗi" --> PL["lost update: retry"]
  RR -- "hết phantom" --> SZ["SERIALIZABLE"]
  SZ -- "Postgres SSI chặn" --> W["write skew"]
```

### Lost update khi hai request cùng nạp tiền
Ví có 100, T1 cộng 10, T2 cộng 50. Cả hai đọc số dư, tính trong ứng dụng rồi ghi lại, nên còn 110 thay vì 160. REPEATABLE READ của MySQL cũng không chặn.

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
Bạn có thể để database tự cộng trừ, khoá dòng ngay khi đọc (pessimistic), hoặc kiểm tra cột version khi ghi (optimistic, hợp khi ít xung đột).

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
**Write skew** xảy ra khi hai transaction đọc cùng dữ liệu nhưng sửa hai dòng khác nhau. Chặn bằng `FOR UPDATE` trên các dòng đã đọc, hoặc cùng khoá một dòng chung trong bảng `shift`.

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
InnoDB khoá mọi bản ghi index nó quét qua. **Deadlock** là khi hai transaction chờ khoá của nhau, InnoDB sẽ huỷ cả transaction của một bên (lỗi 1213).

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
- Undo log bảo đảm atomicity, redo log bảo đảm durability, lock và MVCC bảo đảm isolation.
- REPEATABLE READ của MySQL không chặn lost update và write skew.
- Việc "chưa có thì tạo" phải dựa vào unique constraint.
- Retry cả transaction từ bên ngoài, có giới hạn số lần và backoff.
### Điểm phỏng vấn
- REPEATABLE READ có chống lost update không? → MySQL không chặn, PostgreSQL báo lỗi để retry.
- Chọn optimistic hay pessimistic? → Ít xung đột thì dùng cột version, nhiều xung đột thì dùng `FOR UPDATE`.
- Vì sao retry phải nằm ngoài transaction? → Deadlock đã huỷ cả transaction nên phải chạy lại từ đầu.
### Lỗi thường gặp
- Trên MySQL, `FOR UPDATE` dòng chưa có rồi `INSERT` làm hai request deadlock vì gap lock.
- `UPDATE` theo cột không có index sẽ khoá mọi dòng đã quét, gần như cả bảng.
- Gọi method `@Transactional` trong cùng class thì không qua proxy nên không có transaction.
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

Ví của một khách có 100. Hai request nạp tiền tới cùng lúc, A nạp 10, B nạp 50.

```sql
-- A
START TRANSACTION;
SELECT balance FROM wallet WHERE id = 1;        -- 100
--                 B cũng đọc ra 100, ghi 150 rồi COMMIT
UPDATE wallet SET balance = 110 WHERE id = 1;   -- 100 + 10, tính trong Java
COMMIT;                                         -- số dư cuối cùng: 110
```

Đúng ra phải là 160. Khoản 50 của B biến mất, không exception, log không có gì. MySQL 8.4 để cấu hình mặc định là ra như vậy. Lỗi này tên là lost update, mất cập nhật.

## So sánh isolation level mặc định của PostgreSQL và MySQL

Transaction bảo đảm các câu lệnh bên trong cùng được ghi, hoặc không câu nào được ghi. A và B ở trên đều đúng như vậy, nhưng transaction không bắt B chờ A đọc và ghi xong. Còn hai bên nhìn thấy việc của nhau tới đâu thì do isolation level (mức cô lập) quyết định, và mỗi database đặt mặc định một kiểu.

PostgreSQL mặc định là READ COMMITTED, mỗi câu `SELECT` thấy những gì đã commit tính tới lúc nó chạy. MySQL mặc định là REPEATABLE READ: từ lần đọc đầu tiên, transaction nhìn vào một bản chụp (snapshot), đọc lại mấy lần cũng ra số cũ. Cách này có vẻ an toàn hơn, nhưng tới lúc A ghi 110 thì nó vẫn đè lên 150 của B. Cũng tên REPEATABLE READ, PostgreSQL lại báo lỗi cho A để A chạy lại. Vì vậy khi đổi database, đừng nhìn tên mức cô lập mà đoán.

Nâng cả hệ thống lên SERIALIZABLE thì chặn được, đổi lại là chờ nhau nhiều hơn ở MySQL và chạy lại nhiều hơn ở PostgreSQL. Thường chỉ cần sửa đúng chỗ đang sai.

## Sửa lost update bằng UPDATE nguyên tử hoặc khoá dòng

Phép cộng đang nằm ở Java, giữa lúc đọc và lúc ghi. Đưa nó vào một câu `UPDATE` nguyên tử, `UPDATE wallet SET balance = balance + 10 WHERE id = 1`, thì câu tới sau tự chờ câu trước rồi cộng tiếp vào số mới. Trừ kho cũng vậy, thêm `AND stock >= 1` vào `WHERE` rồi xem câu lệnh đổi được mấy dòng. Mình luôn thử cách này trước.

Khi phải đọc ra, xét vài điều kiện rồi mới quyết, thì đọc bằng `SELECT ... FOR UPDATE` để giữ dòng đó tới lúc commit. Chỗ ít khi hai người cùng sửa thì dùng cột `version`. Hai cách này được đo cạnh nhau ở [bài đặt vé 100 ghế](https://steelreed.com/posts/optimistic-va-pessimistic-locking/).

Có một trường hợp khoá không giúp được, là khi dòng đó chưa tồn tại. Hai request cùng tìm một email, cùng không thấy, cùng tạo tài khoản. Thêm `FOR UPDATE` ở MySQL còn tệ hơn: cả hai cùng giữ được khoá trên khoảng trống (gap lock), rồi cùng `INSERT` và deadlock. Chỗ này cần unique constraint trên email, bên tới sau nhận lỗi trùng.

## Chặn write skew bằng SELECT FOR UPDATE

Ca 7 có hai bác sĩ trực, quy định là lúc nào cũng còn ít nhất một người. Cả hai bấm xin nghỉ cùng lúc. Transaction nào cũng đếm ra 2, thấy cho nghỉ được, rồi sửa dòng của chính mình. Không ai ghi đè ai nên kiểm `version` cũng qua, và ca 7 không còn người nào. Kiểu này tên là write skew.

Cách sửa là bắt hai bên khoá cùng một dòng trước khi đếm:

```sql
SELECT id FROM shift WHERE id = 7 FOR UPDATE;  -- khoá dòng "đại diện" cho cả ca
-- rồi mới đếm và UPDATE doctor_shift
```

Để câu này đứng đầu transaction. Ở MySQL, lỡ có một câu `SELECT` thường chạy trước nó thì lần đếm phía sau vẫn nhìn vào bản chụp cũ. PostgreSQL chạy ở SERIALIZABLE thì tự phát hiện được write skew và báo lỗi cho một bên.

## Retry cả transaction khi gặp deadlock

Khi dùng khoá, sẽ có lúc hai transaction chờ nhau, gọi là deadlock. A chuyển tiền cho B đúng lúc B chuyển cho A, mỗi bên giữ một tài khoản và xin cái còn lại. InnoDB huỷ cả transaction của một bên, báo lỗi 1213. Luôn khoá id nhỏ trước thì gần như hết. Phần còn lại phải thử lại, và thử lại cả transaction:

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

Vòng lặp nằm ngoài vì transaction cũ đã bị huỷ, không còn gì để làm tiếp trong đó. Cũng vì sẽ chạy lại nên đừng gửi email hay gọi API trong `doTransfer`.

Hai thói quen giúp giảm deadlock và thời gian chờ khoá. Cột trong `WHERE` của `UPDATE` nên có index, vì InnoDB khoá mọi bản ghi nó quét qua, thiếu index là gần như khoá cả bảng. Và giữ transaction ngắn: mở lâu thì khoá giữ lâu, database cũng không dọn được bản cũ của các dòng, bảng phình ra và query chậm dần.

## Bài tập

### Bài 1: Flash sale bán quá số hàng trong kho

Sản phẩm còn đúng 1 cái, 1.000 request cùng mua. Code AI viết đọc `stock`, `if (stock > 0)` thì trừ 1, và bán được hơn 1 cái. Sửa thế nào?

::::deep[Lời giải Bài 1]
Đưa điều kiện vào trong câu `UPDATE`:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
-- lần 1: 1 dòng; lần 2: 0 dòng = hết hàng
```

Câu này tự khoá dòng nên các request xếp hàng sẵn, khỏi cần `FOR UPDATE`. Đặt thêm `CHECK (stock >= 0)` trên bảng, để lỡ có chỗ khác quên điều kiện thì database vẫn chặn.
::::

### Bài 2: Chọn cách xử lý deadlock khi chuyển tiền

A chuyển cho B và B chuyển cho A cùng lúc, log có lỗi 1213. AI đưa hai cách: (A) bắt lỗi rồi chạy lại riêng câu `UPDATE` hỏng; (B) khoá hai tài khoản theo id tăng dần, và thử lại cả transaction từ bên ngoài. Bạn chọn cách nào, vì sao?

::::deep[Lời giải Bài 2]
Chọn B. Lúc báo 1213 thì InnoDB đã huỷ cả transaction, kể cả phần trừ tiền đã chạy trước đó. Chạy lại riêng câu `UPDATE` hỏng là chạy nó trong một transaction mới, chỉ có nửa sau: người nhận được cộng mà người gửi không bị trừ. Nếu lỗi đã đi qua repository của Spring thì transaction còn bị đánh dấu rollback-only, và lúc commit bạn nhận `UnexpectedRollbackException`.

```sql
SELECT id FROM account WHERE id = LEAST(:from_id, :to_id) FOR UPDATE;
SELECT id FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- kiểm số dư, rồi hai câu UPDATE
```

Hai request ngược chiều cùng xin id nhỏ trước, nên một bên chờ bên kia xong hẳn rồi mới vào.
::::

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
