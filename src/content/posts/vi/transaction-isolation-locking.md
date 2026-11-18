---
title: "Database: transaction, isolation level và locking"
description: "Vì sao code đúng vẫn sai khi có nhiều request đồng thời: ACID và cách InnoDB làm, isolation level và các anomaly (lost update, write skew), lock, gap lock, deadlock, MVCC, SKIP LOCKED và retry đúng cách."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [acid, isolation-level, mvcc, optimistic-locking, deadlock, skip-locked]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · **6. Transaction và locking**

Một hệ thống chạy đúng khi chỉ có một người dùng vẫn có thể sai khi có hai request chạm vào cùng một dòng: bán quá số hàng còn lại, mất tiền khi hai lần nạp ví chạy cùng lúc, job bị chạy hai lần. Bài này nói về những thứ giữ dữ liệu đúng khi đồng thời: transaction và ACID, isolation level và các anomaly, các loại lock trong InnoDB, deadlock, MVCC, và cách retry cho đúng.

Nên đọc trước: [Index và hiệu năng truy vấn](/posts/database-phan-3), vì InnoDB khoá **bản ghi trong index**, nên hiểu index mới hiểu được vì sao một câu `UPDATE` có thể khoá cả bảng.

Dialect: MySQL 8 với InnoDB, các ví dụ chạy thử trên MySQL 8.4. Chỗ nào PostgreSQL khác đáng kể đều có ghi chú.

## 1. Transaction và ACID

**Transaction** là một nhóm thao tác được xử lý như một đơn vị: thành công hết hoặc không có gì xảy ra.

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
| **Consistency** | Chuyển từ trạng thái hợp lệ sang trạng thái hợp lệ (ràng buộc luôn đúng) | Constraint, FK, cộng với logic đúng của ứng dụng |
| **Isolation** | Transaction đồng thời không thấy trạng thái dở dang của nhau (ở mức độ tuỳ isolation level) | Lock + MVCC |
| **Durability** | Đã commit thì không mất khi crash | **Redo log** (WAL) được ghi và fsync khi commit, rồi mới ghi dần page dữ liệu |

:::tradeoff[`innodb_flush_log_at_trx_commit`: an toàn hay tốc độ commit]{level=senior}
Về durability: `innodb_flush_log_at_trx_commit = 1` (mặc định) fsync redo log mỗi lần commit, an toàn nhất. Đặt 2 hoặc 0 nhanh hơn nhưng có thể mất khoảng 1 giây giao dịch khi crash hệ điều hành/máy. Postgres có `synchronous_commit` với ý tương tự.
:::

:::pitfall[`@Transactional` bị bỏ qua khi gọi từ method trong cùng class]{level=mid}
Phía Spring: `@Transactional` mở transaction qua proxy. Gọi một method `@Transactional` từ method khác **trong cùng class** (self-invocation) thì không đi qua proxy, nên không có transaction. Mặc định Spring chỉ rollback với `RuntimeException`/`Error`, không rollback với checked exception trừ khi khai `rollbackFor`. Và đừng gọi HTTP sang service khác bên trong transaction: transaction kéo dài sẽ giữ lock và giữ connection trong pool.
:::

## 2. Isolation level và các anomaly

Chạy nhiều transaction đồng thời có thể sinh ra các hiện tượng sau:

| Anomaly | Mô tả |
| --- | --- |
| **Dirty read** | Đọc được dữ liệu transaction khác **chưa commit** (rồi nó rollback). |
| **Non-repeatable read** | Đọc cùng một dòng hai lần trong một transaction, ra hai giá trị khác nhau vì transaction khác đã update và commit. |
| **Phantom read** | Chạy cùng một điều kiện hai lần, lần sau xuất hiện **dòng mới** (do transaction khác insert). |
| **Lost update** | Hai transaction cùng đọc rồi cùng ghi dựa trên giá trị đã đọc; ghi sau đè mất ghi trước. |
| **Write skew** | Hai transaction đọc cùng một tập dữ liệu, mỗi bên ghi vào **dòng khác nhau**, và tổ hợp kết quả vi phạm ràng buộc (ví dụ: "luôn phải có ít nhất 1 bác sĩ trực", hai bác sĩ cùng xin nghỉ cùng lúc). |

Chuẩn SQL định nghĩa bốn mức:

| Level | Dirty read | Non-repeatable | Phantom |
| --- | --- | --- | --- |
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Không | Có thể | Có thể |
| REPEATABLE READ | Không | Không | Có thể (theo chuẩn) |
| SERIALIZABLE | Không | Không | Không |

Thực tế từng DB khác chuẩn đáng kể, và phỏng vấn senior hay xoáy vào đây:

:::pitfall[REPEATABLE READ của InnoDB không chống lost update và write skew]{level=senior}
Isolation level thực tế của từng DB khác chuẩn SQL:

- **MySQL InnoDB mặc định REPEATABLE READ.** Đọc thường (consistent read) dùng một snapshot tạo ở lần đọc đầu tiên, nên không thấy phantom. Đọc có khoá (`SELECT ... FOR UPDATE`, `UPDATE`, `DELETE`) đọc **bản mới nhất** và dùng **next-key lock** (khoá dòng + khoảng trống trước nó) để chặn insert phantom. Nhưng InnoDB RR **không phát hiện lost update** và **không chống write skew**.
- **PostgreSQL mặc định READ COMMITTED.** Mức REPEATABLE READ của Postgres là snapshot isolation thật: nếu hai transaction cùng sửa một dòng, transaction thứ hai bị lỗi `could not serialize access due to concurrent update` và phải retry, nên lost update bị chặn. SERIALIZABLE của Postgres (SSI) chặn được cả write skew.
- Oracle không có READ UNCOMMITTED và REPEATABLE READ.
:::

### Lost update: ví dụ thật

Mình chạy thử trên MySQL 8.4 (mặc định REPEATABLE READ): ví có 100, T1 cộng 10, T2 cộng 50, mỗi bên **đọc giá trị trong ứng dụng rồi ghi lại**.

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

Kết quả cuối là **110** thay vì 160. Nâng isolation level lên RR không cứu được trong MySQL. Có bốn cách sửa:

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
Khi ứng dụng đọc giá trị rồi ghi lại (dễ gây lost update), có thể khoá lạc quan bằng cột `version` (`UPDATE ... WHERE id = ? AND version = ?`) hoặc khoá bi quan bằng `SELECT ... FOR UPDATE`.

JPA/Hibernate có `@Version` cho khoá lạc quan (ném `OptimisticLockException`) và `@Lock(LockModeType.PESSIMISTIC_WRITE)` cho khoá bi quan.

| | Optimistic | Pessimistic |
| --- | --- | --- |
| Phù hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, mỗi lần thử lại tốn kém |
| Chi phí | Retry khi xung đột | Giữ lock, giảm throughput, có thể deadlock |
| Giữ được qua nhiều request | Có (version gửi về client) | Không (lock chỉ sống trong transaction) |
:::

### Write skew: ví dụ và cách chặn

Quy tắc: mỗi ca trực phải còn ít nhất một bác sĩ. Hai bác sĩ của ca 7 cùng bấm "xin nghỉ" cùng lúc. Mỗi transaction đếm thấy còn 2 người trực, thấy "nghỉ được", rồi mỗi bên sửa **dòng của chính mình**. Không có dòng nào bị hai bên cùng sửa, nên cả MySQL RR lẫn Postgres RR đều cho qua, và ca 7 không còn ai.

Cách chặn là biến xung đột "ẩn" thành xung đột trên cùng một dòng:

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

Không viết `SELECT COUNT(*) ... FOR UPDATE`: MySQL chấp nhận, nhưng PostgreSQL báo lỗi vì không cho `FOR UPDATE` đi cùng hàm tổng hợp. Cách 2 hữu ích khi tập dòng cần khoá có thể **chưa tồn tại** (ví dụ "không được đặt hai lịch chồng giờ"), vì không thể khoá dòng chưa có. Trên Postgres còn có lựa chọn chạy transaction ở SERIALIZABLE và retry khi gặp lỗi serialization.

### Chọn isolation level trong thực tế

:::tradeoff[READ COMMITTED hay REPEATABLE READ cho MySQL]{level=senior}
MySQL InnoDB mặc định REPEATABLE READ. Nhiều hệ thống lớn chuyển sang READ COMMITTED.

- **REPEATABLE READ:** một snapshot cho cả transaction, nên báo cáo nhiều câu `SELECT` thấy dữ liệu nhất quán. Đổi lại, đọc có khoá dùng next-key/gap lock, nên dễ có lock chờ và deadlock khi nhiều transaction insert vào cùng một khoảng.
- **READ COMMITTED:** mỗi câu lệnh một snapshot mới, gần như không có gap lock, và InnoDB nhả lock trên những dòng đã quét nhưng không khớp `WHERE`. Ít deadlock hơn, throughput ghi tốt hơn. Đổi lại, hai câu đọc trong cùng transaction có thể thấy dữ liệu khác nhau, và binlog phải ở dạng `ROW` (mặc định từ MySQL 5.7.7).

Cả hai đều **không** chống lost update hay write skew. Chọn RC hay RR không thay được việc viết update nguyên tử, khoá tường minh hoặc version. PostgreSQL mặc định đã là READ COMMITTED.
:::

## 3. Locking và MVCC

### 3.1. Các loại lock trong InnoDB

- **Shared (S)** và **Exclusive (X)** lock ở mức dòng. `SELECT ... FOR SHARE` lấy S, `FOR UPDATE`/`UPDATE`/`DELETE` lấy X.

:::pitfall[`UPDATE` trên cột không có index có thể khoá cả bảng]{level=senior}
InnoDB khoá **bản ghi trong index**, không khoá "dòng" trừu tượng. `UPDATE ... WHERE note = 'x'` trên cột không có index phải quét và **khoá mọi dòng đã quét** (ở RR). Một câu update thiếu index có thể khoá cả bảng.
:::

- **Gap lock** khoá khoảng trống giữa các bản ghi index; **next-key lock** = record lock + gap lock trước nó. Chúng có ở RR để chống phantom, và là nguồn deadlock "khó hiểu" khi nhiều transaction insert vào cùng một khoảng. Ở READ COMMITTED, InnoDB gần như không dùng gap lock.
- **Metadata lock (MDL):** `ALTER TABLE` phải chờ mọi transaction đang dùng bảng kết thúc. Một transaction quên commit + một lệnh `ALTER` = mọi query sau đều xếp hàng chờ. Đây là một sự cố production kinh điển.

Muốn thấy chính xác từng câu lệnh khoá gì (record, gap, next-key, insert intention, intention lock, AUTO-INC) ở RR và RC, bài [Lock trong InnoDB](/posts/innodb-lock-va-data-locks) đọc `performance_schema.data_locks` cho từng trường hợp trên MySQL 8.4.

### 3.2. `SKIP LOCKED` và `NOWAIT`

Mẫu "job queue trong database" (MySQL 8+, Postgres 9.5+):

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

Nhiều worker chạy song song mà không giành nhau cùng một job và không phải chờ nhau. `NOWAIT` thì báo lỗi ngay thay vì chờ lock.

Bản đầy đủ của mẫu job queue này, có lease `locked_until` cho worker chết giữa chừng, job dọn dẹp trả việc quá hạn về hàng chờ và partial index chỉ trên các dòng còn chờ, nằm ở mục "Database làm queue" của bài [Message broker và cách chọn broker](/posts/message-broker-va-cach-chon).

:::tradeoff[Job queue trong database (`SKIP LOCKED`) hay message broker]{level=senior}
Bảng `job` + `FOR UPDATE SKIP LOCKED` đủ cho hàng chục đến vài trăm job mỗi giây và có một ưu điểm lớn: tạo job **trong cùng transaction** với dữ liệu nghiệp vụ (đặt đơn và tạo job gửi email cùng commit hoặc cùng rollback), không cần thêm hạ tầng. Cái giá: mọi worker poll database, bảng job phình to nếu không dọn, và khó fan-out một sự kiện cho nhiều consumer.

Message broker (Kafka, RabbitMQ) hợp khi throughput cao, nhiều consumer độc lập, hoặc cần giữ lại luồng sự kiện. Cái giá: thêm một hệ thống phải vận hành, và mất tính nguyên tử với database; muốn vừa ghi DB vừa phát sự kiện an toàn thì cần **transactional outbox** (ghi sự kiện vào bảng outbox trong cùng transaction, một tiến trình khác đẩy sang broker).
:::

### 3.3. Deadlock

T1 khoá A rồi chờ B, T2 khoá B rồi chờ A. InnoDB phát hiện vòng chờ, rollback một bên (lỗi 1213) để bên kia chạy tiếp. Cách phòng:

1. **Khoá theo thứ tự nhất quán**, ví dụ chuyển tiền luôn khoá tài khoản có id nhỏ trước.
2. Giữ transaction **ngắn**, không gọi mạng bên trong.
3. Có index cho điều kiện `WHERE` của `UPDATE`/`DELETE` để khoá ít dòng.
4. **Retry** có giới hạn khi gặp deadlock, vì deadlock là chuyện bình thường của hệ thống đồng thời, không phải bug cần loại bỏ tuyệt đối. Xem chi tiết lần gần nhất bằng `SHOW ENGINE INNODB STATUS`.

Bài [Đặt vé máy bay: giữ ghế khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) áp các ý trên vào một bài toán thật: chạy thử deadlock khi khoá ghế theo thứ tự khách bấm (và sửa bằng `ORDER BY` cố định), cạm bẫy `SKIP LOCKED` báo hết ghế trong khi vẫn còn ghế, và conditional update cho bộ đếm ghế không cần khoá trước.

### 3.4. MVCC: đọc không chặn ghi

**MVCC** (Multi-Version Concurrency Control): thay vì bắt người đọc chờ người ghi, DB giữ **nhiều phiên bản** của một dòng. Mỗi transaction đọc phiên bản phù hợp với snapshot của nó.

- **InnoDB:** dòng mới nằm trong clustered index; các phiên bản cũ được dựng lại từ **undo log** theo chuỗi con trỏ. Mỗi consistent read có một **read view** (danh sách transaction đang chạy) để quyết định phiên bản nào "nhìn thấy được". RC tạo read view mới cho **mỗi câu lệnh**, RR tạo **một lần** cho cả transaction.
- **PostgreSQL:** mỗi lần `UPDATE` tạo **một bản sao dòng mới** trong heap, bản cũ được đánh dấu bằng `xmax`. `VACUUM` dọn bản cũ sau.

:::pitfall[Transaction chạy lâu làm undo log hoặc dead tuple phình to]{level=senior}
Với MVCC, hệ quả production: **transaction chạy lâu là kẻ thù**. Nó giữ snapshot cũ, nên undo log (MySQL, theo dõi qua *history list length*) hoặc dead tuple (Postgres) không dọn được. Bảng phình to, mọi query chậm dần. Một batch job mở transaction 2 tiếng, hay một phiên console để `BEGIN` rồi đi ăn trưa, đều có thể gây chuyện này.
:::

Bên trong MVCC (undo log, read view, purge, số đo history list length) và so sánh với PostgreSQL nằm ở bài [Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log); cách tìm và sửa các transaction mở quá lâu nằm ở bài [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).

### 3.5. Check-then-insert và gap lock

Một mẫu code rất phổ biến: "nếu chưa có thì tạo", và người viết thêm `FOR UPDATE` cho "an toàn".

```sql
START TRANSACTION;
SELECT * FROM wallet WHERE user_id = 42 FOR UPDATE;   -- chưa có dòng nào
-- ứng dụng thấy rỗng nên insert
INSERT INTO wallet (user_id, balance) VALUES (42, 0);
COMMIT;
```

:::pitfall[`SELECT ... FOR UPDATE` trên dòng chưa tồn tại gây deadlock khi hai request cùng insert]{level=senior}
Ở REPEATABLE READ, `SELECT ... FOR UPDATE` không tìm thấy dòng nào sẽ lấy **gap lock** trên khoảng mà dòng đó lẽ ra nằm. Gap lock của hai transaction **không xung đột nhau**, nên cả hai cùng qua bước kiểm tra. Sau đó mỗi bên `INSERT` phải xin *insert intention lock* trên đúng khoảng đó, bị gap lock của bên kia chặn: vòng chờ, InnoDB rollback một bên với lỗi 1213.

Cách đúng là để **unique constraint** làm việc kiểm tra: `INSERT ... ON DUPLICATE KEY UPDATE` hoặc `INSERT IGNORE` rồi xem affected rows (MySQL), `INSERT ... ON CONFLICT DO NOTHING` (Postgres). Hoặc cứ insert và bắt lỗi duplicate key. Không có unique constraint thì không có cách nào chắc chắn chặn được dòng trùng.
:::

Unique constraint còn là nền của idempotency. Bài [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan) giải thích vì sao một cái lock (kể cả `FOR UPDATE` hay Redis lock) không phải idempotency: lock chặn chạy song song chứ không chặn retry tới sau khi lần đầu đã xong. Bài đó cũng đo hành vi chờ của unique index: ở PostgreSQL, `INSERT ... ON CONFLICT DO NOTHING` thứ hai **chờ** transaction đang giữ cùng key commit hoặc rollback rồi mới trả kết quả.

### 3.6. Retry đúng cách

Deadlock, lock wait timeout và lỗi serialization (Postgres) là chuyện bình thường của hệ thống đồng thời. Ứng dụng phải retry, nhưng phải retry **cả transaction**:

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

Spring dịch lỗi deadlock của MySQL (1213) và lỗi serialization của Postgres (SQLState `40001`) thành các lớp con của `ConcurrencyFailureException`, nên bắt một lớp cha là đủ. Spring Retry (`@Retryable`) làm được việc tương tự, miễn là nó nằm **bên ngoài** proxy transaction.

:::pitfall[Retry bên trong cùng một transaction sau deadlock là vô nghĩa]{level=senior}
Khi InnoDB chọn transaction của bạn làm nạn nhân deadlock (lỗi 1213), nó **rollback cả transaction**, không chỉ câu lệnh vừa lỗi. Bắt exception rồi chạy lại riêng câu `UPDATE` đó sẽ chạy trong một transaction mới ngầm định (autocommit), mất hết các thay đổi trước đó, dữ liệu nửa vời. Với Spring, transaction đã bị đánh dấu rollback-only, nên commit cuối sẽ ném `UnexpectedRollbackException`.

Quy tắc: vòng retry nằm **ngoài** ranh giới transaction (`TransactionTemplate` trong vòng lặp, hoặc `@Retryable` bọc ngoài method `@Transactional`), có giới hạn số lần và có backoff ngẫu nhiên. Thao tác bên trong phải chạy lại an toàn, nên đừng gửi email hay gọi API bên ngoài trong transaction có thể bị retry.
:::

Muốn xem các lỗi này được chỉ ra trong một PR thật, bài [Code review: hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) review luồng đặt phòng của một dự án Spring Boot, trong đó có gửi email và phát event ngay trong transaction.

### 3.7. Advisory lock: khoá theo tên

Đôi khi thứ cần khoá không phải một dòng mà là một "việc": chỉ một instance được chạy job đối soát lúc 2 giờ sáng, hay chỉ một request được tạo báo cáo cho khách 42 tại một thời điểm.

:::til[Database có sẵn advisory lock để khoá theo tên, không cần bảng]{level=senior}
MySQL có `GET_LOCK('report:42', 5)` (chờ tối đa 5 giây, trả 1 nếu lấy được) và `RELEASE_LOCK('report:42')`. Lock này gắn với **session/connection**, không gắn với transaction: commit không nhả nó, và với connection pool, quên `RELEASE_LOCK` thì lock sống tới khi connection bị đóng. PostgreSQL có `pg_advisory_xact_lock(key)` tự nhả khi transaction kết thúc, an toàn hơn với pool, và `pg_try_advisory_lock` để thử không chờ. Thư viện như ShedLock dùng ý tưởng tương tự (bằng một bảng lock) để `@Scheduled` chỉ chạy trên một instance.
:::

Khi việc cần khoá không nằm trong một transaction DB (gọi API bên ngoài, job chạy trên nhiều pod), người ta hay nghĩ tới Redis lock. Mục "Khi nào không cần Redis lock" của bài [Review code distributed lock bằng Redis](/posts/redis-distributed-lock-review) so sánh Redis lock với các cơ chế của database (câu lệnh có điều kiện, optimistic lock, `FOR UPDATE`, advisory lock) và chỉ ra lúc nào mới thật sự cần Redis.

## Bài tập

Phần này khoá học không có bài tập. Đây là các bài mình tự đặt để luyện những ý ở trên.

### Bài 1: Bán hàng flash sale không bị âm kho

**Đề:** 1.000 request đồng thời mua sản phẩm còn 1 cái. Code hiện tại: đọc `stock`, `if (stock > 0)` thì `UPDATE stock = stock - 1`. Kết quả bán được nhiều hơn 1. Sửa.

**Lời giải:** bỏ check-then-act ở tầng ứng dụng, đẩy điều kiện vào câu `UPDATE` nguyên tử:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
```

Mình chạy thử: lần mua thứ nhất affected rows = 1, lần thứ hai = 0. Trong Java, `int updated = repo.decrementStock(id)`; nếu `updated == 0` thì trả "hết hàng". Câu `UPDATE` lấy X lock trên dòng, nên các request được tuần tự hoá ngay trên dòng đó, không cần `SELECT ... FOR UPDATE` riêng. Thêm `CHECK (stock >= 0)` làm lưới an toàn cuối cùng. Ở quy mô rất lớn, một dòng "nóng" thành nút thắt; khi đó mới cần đến Redis `DECR` hoặc chia kho thành nhiều dòng (bucket).

Cùng mẹo update có điều kiện còn làm handler idempotent: trong case study tự huỷ chuyến xe ở [Redis: chọn cấu trúc dữ liệu](/posts/redis-cau-truc-du-lieu-thuc-te), lệnh huỷ là `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`, nên worker chạy trùng hay tranh với tài xế vừa nhận chuyến chỉ nhận về 0 dòng.

### Bài 2: Job queue nhiều worker

**Đề:** 5 instance cùng xử lý bảng `job`, đôi khi một job bị chạy hai lần. Sửa.

**Lời giải:** mỗi worker lấy job bằng `SELECT ... FOR UPDATE SKIP LOCKED` rồi đổi trạng thái sang `RUNNING` trong cùng transaction (mục 3.2). Cần index `(status, run_at)`. Thêm `locked_until`/`heartbeat` để job của worker chết giữa chừng được nhận lại, và làm handler **idempotent**, vì "exactly once" không có thật khi có crash.

### Bài 3: Chuyển tiền không deadlock

**Đề:** API chuyển tiền giữa hai tài khoản. Khi A chuyển cho B và B chuyển cho A cùng lúc, log thỉnh thoảng có lỗi deadlock 1213. Sửa sao cho không deadlock và không bao giờ âm số dư.

**Lời giải:** deadlock xảy ra vì request 1 khoá A rồi chờ B, request 2 khoá B rồi chờ A. Luôn khoá theo **thứ tự id tăng dần**, bất kể chiều chuyển:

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

Hai request ngược chiều giờ cùng xin lock của tài khoản id nhỏ trước, nên một bên chờ bên kia xong hẳn, không còn vòng chờ. Thêm `CHECK (balance >= 0)` làm lưới an toàn. Vẫn giữ vòng retry ở mục 3.6, vì deadlock còn có thể đến từ chỗ khác (gap lock, index phụ). Nếu `from_id = to_id` thì từ chối ngay ở tầng ứng dụng. Về phía API, client nên gửi kèm idempotency key để bấm hai lần không chuyển hai lần.

## Câu hỏi phỏng vấn

### Junior

:::interview[ACID là gì?]{level=junior}
Atomicity (tất cả hoặc không gì cả), Consistency (luôn giữ ràng buộc hợp lệ), Isolation (transaction đồng thời không thấy trạng thái dở dang của nhau theo mức isolation), Durability (đã commit thì không mất khi crash, nhờ redo log/WAL).
:::

:::interview[Dirty read, non-repeatable read và phantom read khác nhau thế nào?]{level=junior}
Dirty read: đọc được dữ liệu transaction khác **chưa commit**. Non-repeatable read: đọc lại **cùng một dòng** trong một transaction thấy giá trị khác vì transaction khác đã sửa và commit. Phantom read: chạy lại **cùng điều kiện** thấy xuất hiện dòng mới do transaction khác insert. READ COMMITTED chặn cái đầu, REPEATABLE READ chặn thêm cái thứ hai, SERIALIZABLE chặn cả ba.
:::

### Mid

:::interview[Optimistic và pessimistic locking khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
Optimistic: không khoá, kiểm tra cột version khi ghi, xung đột thì retry. Hợp khi xung đột hiếm và cần giữ qua nhiều request. Pessimistic: `SELECT ... FOR UPDATE` khoá dòng trong transaction. Hợp khi xung đột thường xuyên hoặc retry đắt, nhưng giảm throughput và có thể deadlock.
:::

:::interview[Deadlock là gì và bạn phòng tránh thế nào?]{level=mid}
Hai (hoặc nhiều) transaction chờ lock của nhau thành vòng: T1 giữ A chờ B, T2 giữ B chờ A. InnoDB phát hiện vòng và rollback một bên (lỗi 1213). Phòng: khoá theo thứ tự nhất quán, giữ transaction ngắn, có index cho `WHERE` của `UPDATE`/`DELETE` để khoá ít dòng, và luôn có retry giới hạn bọc ngoài transaction vì không thể loại bỏ deadlock hoàn toàn.
:::

:::interview[`FOR UPDATE SKIP LOCKED` dùng để làm gì?]{level=mid}
Để nhiều worker lấy việc từ một bảng mà không giành nhau và không chờ nhau: mỗi worker khoá một lô dòng sẵn sàng, dòng nào worker khác đã khoá thì bỏ qua. Dùng cho job queue trong database, phát vé/mã giảm giá từ một kho có sẵn. Cần index cho điều kiện lọc và thứ tự, và handler phải idempotent vì worker có thể chết giữa chừng.
:::

### Senior

:::interview[MySQL REPEATABLE READ có chống được lost update không? So với PostgreSQL.]{level=senior}
Không, nếu ứng dụng đọc giá trị rồi ghi lại giá trị tính sẵn. InnoDB cho câu `UPDATE` ghi đè lên bản mới nhất mà không báo lỗi. PostgreSQL REPEATABLE READ phát hiện dòng đã bị transaction khác sửa sau snapshot và ném serialization error để ứng dụng retry. Cách sửa trung lập DB: update nguyên tử (`SET x = x + ?`), điều kiện trong WHERE, `FOR UPDATE`, hoặc optimistic version.
:::

:::interview[Write skew là gì, isolation level nào chặn được?]{level=senior}
Hai transaction cùng đọc một tập dữ liệu thoả ràng buộc, mỗi bên sửa một dòng khác nhau, tổ hợp lại vi phạm ràng buộc (hai bác sĩ cùng xin nghỉ khi chỉ còn hai người trực). Snapshot isolation (MySQL RR, Postgres RR) không chặn được. Cần SERIALIZABLE (Postgres SSI), hoặc khoá tường minh tập dữ liệu đã đọc (`FOR UPDATE` trên các dòng liên quan, hoặc khoá một dòng "đại diện"), hoặc biến ràng buộc thành constraint của DB.
:::

:::interview[MVCC hoạt động thế nào trong InnoDB và vì sao transaction dài nguy hiểm?]{level=senior}
Mỗi dòng có id transaction cuối cùng sửa nó và con trỏ tới undo log chứa phiên bản cũ. Consistent read dùng read view để chọn phiên bản nhìn thấy được, dựng lại từ undo nếu cần. Transaction dài giữ read view cũ nên purge không dọn được undo log (history list length tăng), mọi đọc phải lội qua chuỗi phiên bản dài hơn, hiệu năng giảm. Nó còn giữ lock và metadata lock, có thể chặn `ALTER TABLE`.
:::

:::interview[Một câu UPDATE gây khoá diện rộng và deadlock, bạn điều tra thế nào?]{level=senior}
Kiểm tra `WHERE` có dùng index không, vì InnoDB khoá mọi bản ghi index nó quét, quét cả bảng là khoá cả bảng. Xem `SHOW ENGINE INNODB STATUS` (phần LATEST DETECTED DEADLOCK), `performance_schema.data_locks` để biết khoá nào đang giữ/chờ. Sửa: thêm index, khoá theo thứ tự nhất quán, rút ngắn transaction, cân nhắc READ COMMITTED để giảm gap lock nếu nghiệp vụ cho phép, và retry khi deadlock.
:::

:::interview[Vì sao vòng retry phải nằm ngoài transaction?]{level=senior}
Khi deadlock hoặc lỗi serialization xảy ra, database rollback **cả transaction**, và Spring đánh dấu transaction là rollback-only. Chạy lại một câu lệnh bên trong sẽ mất các thay đổi trước đó hoặc kết thúc bằng `UnexpectedRollbackException`. Retry đúng là mở một transaction mới cho mỗi lần thử: `TransactionTemplate` trong vòng lặp, hoặc `@Retryable` bọc ngoài proxy `@Transactional`, có giới hạn số lần, backoff ngẫu nhiên, và không có side effect bên ngoài trong transaction.
:::

:::interview[Hai request cùng "nếu chưa có thì tạo" một bản ghi. Làm sao không bị trùng?]{level=senior}
Kiểm tra ở ứng dụng rồi insert luôn có race. Thêm `SELECT ... FOR UPDATE` trên dòng chưa tồn tại cũng không giúp, ở RR còn gây deadlock vì gap lock của hai bên không xung đột nhưng cùng chặn insert của nhau. Cách đúng: unique constraint trên khoá nghiệp vụ, rồi `INSERT ... ON DUPLICATE KEY UPDATE`/`INSERT IGNORE` (MySQL) hoặc `ON CONFLICT` (Postgres), hoặc insert và bắt lỗi duplicate để đọc lại bản ghi đã có.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| isolation level | /ˌaɪsəˈleɪʃn ˈlevl/ | mức cô lập | "Postgres defaults to READ COMMITTED, while MySQL defaults to REPEATABLE READ." |
| lost update | /lɒst ˈʌpdeɪt/ | mất cập nhật | "A read-modify-write in application code caused a lost update." |
| write skew | /raɪt skjuː/ | lệch ghi | "Snapshot isolation doesn't prevent write skew; you need SERIALIZABLE or explicit locks." |
| deadlock | /ˈdedlɒk/ | khoá chết | "We avoid deadlocks by always locking accounts in ascending id order." |
| pessimistic locking | /ˌpesɪˈmɪstɪk ˈlɒkɪŋ/ | khoá bi quan | "Pessimistic locking makes sense when conflicts are frequent." |
| optimistic locking | /ˌɒptɪˈmɪstɪk ˈlɒkɪŋ/ | khoá lạc quan | "With optimistic locking, a version column detects concurrent changes." |
| snapshot | /ˈsnæpʃɒt/ | ảnh chụp dữ liệu tại một thời điểm | "Each transaction reads from a consistent snapshot." |
| dirty read | /ˈdɜːti riːd/ | đọc dữ liệu chưa commit | "READ COMMITTED already rules out dirty reads." |
| gap lock | /ɡæp lɒk/ | khoá khoảng trống giữa các bản ghi index | "The deadlock came from gap locks taken by two locking reads on a missing row." |
| serialization failure | /ˌsɪəriəlaɪˈzeɪʃn ˈfeɪljə/ | lỗi do DB không thể xếp các transaction thành thứ tự tuần tự | "On a serialization failure we retry the whole transaction." |
| backoff | /ˈbækɒf/ | chờ tăng dần trước khi thử lại | "Retries use a small randomized backoff so they don't collide again." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần cùng kết quả | "Job handlers must be idempotent because retries will happen." |
| bloat | /bləʊt/ | phình to | "Long-running transactions cause table bloat in Postgres." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
