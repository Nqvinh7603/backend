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

Bài [transaction, isolation level và locking](/posts/transaction-isolation-locking) đã trả lời câu hỏi "dùng thế nào": ACID là gì, mỗi isolation level chặn anomaly nào, khi nào khoá dòng. Bài này đi xuống một tầng: **database làm gì bên dưới** để giữ được những lời hứa đó, và vì sao chính cơ chế ấy khiến một transaction mở quá lâu làm chậm cả hệ thống.

Bốn phần chính:

1. Chạy lại các anomaly ở cả bốn isolation level trên MySQL 8.4 và PostgreSQL 16, xem kết quả thật khác bảng lý thuyết ở đâu.
2. Một câu `UPDATE` đi qua redo log, buffer pool và đĩa như thế nào (write-ahead logging).
3. MVCC trong InnoDB: undo log, read view, purge, và cái giá đo được của history list length.
4. MVCC trong PostgreSQL: phiên bản nằm ngay trong bảng, `xmin`/`xmax` và VACUUM.

Phần 2 của cụm, [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim), dùng những hiểu biết này để tìm và sửa bốn kiểu transaction có vấn đề trong production.

Mọi số liệu trong bài là từ thí nghiệm mình chạy trên Docker (MySQL 8.4.11, PostgreSQL 16.14) bằng JDK 21. Nên đọc trước bài [transaction, isolation level và locking](/posts/transaction-isolation-locking).

## 1. Chạy lại bốn isolation level

Bảng "level nào chặn anomaly nào" trong sách là theo chuẩn SQL. Mỗi database cài đặt khác nhau, nên cách chắc chắn nhất là chạy thử. Mình viết một chương trình Java mở **hai connection**, mỗi connection có một thread riêng, và đẩy từng câu lệnh theo đúng thứ tự thời gian của kịch bản. Nếu một câu không xong sau 400 ms thì ghi nhận là "bị chặn" (đang chờ lock) rồi chạy bước tiếp theo của transaction kia. Code đầy đủ ở phần Bài tập.

Dữ liệu: bảng `acct` có 3 dòng, mỗi dòng `balance = 100`, hai dòng có `on_call = TRUE`.

| Kịch bản | Level | MySQL 8.4 | PostgreSQL 16 |
| --- | --- | --- | --- |
| Dirty read: T1 sửa chưa commit, T2 đọc | RU | **T2 thấy 0** | T2 thấy 100 |
| | RC, RR | thấy 100 | thấy 100 |
| | SERIALIZABLE | T2 **bị chặn** tới khi T1 xong | thấy 100 |
| Non-repeatable read: T1 đọc hai lần, giữa chừng T2 sửa và commit | RU, RC | **100 rồi 50** | **100 rồi 50** |
| | RR, SER | 100 rồi 100 | 100 rồi 100 |
| Phantom: T1 đếm hai lần, giữa chừng T2 insert và commit | RU, RC | **3 rồi 4** | **3 rồi 4** |
| | RR | 3 rồi 3 | 3 rồi 3 |
| | SER | 3 rồi 3, insert của T2 **bị chặn** tới khi T1 commit | 3 rồi 3, không ai bị chặn |
| Lost update: cả hai đọc 100, tính trong app rồi ghi | RU, RC | **còn 110** (mất +50) | **còn 110** |
| | RR | **còn 110** | T1 lỗi `could not serialize access due to concurrent update` |
| | SER | T2 bị chặn, T1 bị chọn làm nạn nhân **deadlock** | T1 lỗi serialization |
| Write skew: hai bác sĩ cùng thấy 2 người trực, mỗi người tự nghỉ | RU, RC, RR | **còn 0 người trực** | **còn 0 người trực** |
| | SER | T2 bị **deadlock**, còn 1 người | T2 lỗi khi commit (`read/write dependencies`), còn 1 người |

Đọc bảng này rút ra được mấy điều mà slide (và nhiều bài viết) nói chưa chuẩn.

:::pitfall[READ UNCOMMITTED không phải "chế độ nhanh" cho hệ thống ghi log]{level=mid}
Một gợi ý hay gặp: dùng READ UNCOMMITTED cho hệ thống ghi log tần suất cao vì "ưu tiên tốc độ hơn độ chính xác". Lập luận này sai ở hai chỗ.

- Với MVCC, người đọc vốn **không chặn** người ghi và ngược lại ở RC/RR. Bỏ qua phiên bản đã commit không làm insert nhanh hơn chút nào. Thứ làm hệ thống log chậm là fsync, index và kích thước transaction, không phải isolation level.
- PostgreSQL **không có** READ UNCOMMITTED thật: đặt RU thì vẫn chạy như READ COMMITTED (bảng trên: T2 vẫn thấy 100).

RU chỉ có chỗ dùng hẹp: ví dụ xem tiến độ một batch đang chạy trên MySQL mà chấp nhận số liệu có thể bị rollback.
:::

:::pitfall[SERIALIZABLE của MySQL và PostgreSQL chạy theo hai cơ chế khác nhau]{level=senior}
Câu "SERIALIZABLE khoá mọi dòng nó đọc" chỉ đúng với **InnoDB**: khi tắt autocommit, mọi `SELECT` thường bị đổi ngầm thành `SELECT ... FOR SHARE`, nên người ghi phải chờ người đọc. Trong thí nghiệm, lost update và write skew ở MySQL SERIALIZABLE kết thúc bằng **deadlock** (cả hai giữ khoá S, cả hai xin khoá X).

PostgreSQL dùng **Serializable Snapshot Isolation (SSI)**: không ai bị chặn, database theo dõi quan hệ đọc/ghi giữa các transaction và **huỷ** một bên khi phát hiện vòng phụ thuộc (SQLState `40001`). Hệ quả: ở cả hai database, chọn SERIALIZABLE nghĩa là ứng dụng **bắt buộc có vòng retry cả transaction**. Câu "SERIALIZABLE hiếm khi dùng" đúng hơn với MySQL; với PostgreSQL, SSI + retry là lựa chọn hợp lý cho các nghiệp vụ có write skew khó khoá tường minh.
:::

Hai điều khác cũng nên nhớ:

- **REPEATABLE READ của InnoDB không chống lost update**, còn REPEATABLE READ của PostgreSQL thì có (báo lỗi để bạn retry). Đây là câu phỏng vấn senior kinh điển.
- Gợi ý "dùng READ COMMITTED cho hệ thống tài chính" chỉ đúng một nửa: RC chặn dirty read, nhưng tiền vẫn mất nếu code đọc-tính-ghi trong ứng dụng (dòng lost update ở trên). Tính đúng của tiền đến từ câu `UPDATE` nguyên tử, khoá dòng hoặc version, không đến từ isolation level. [Phần 4](/posts/optimistic-va-pessimistic-locking) của cụm đo chuyện này bằng số trên bài đặt vé.

## 2. Đường đi của một lần ghi: write-ahead logging

Durability nghe đơn giản ("commit rồi thì không mất"), nhưng nếu mỗi lần commit phải ghi ngay page dữ liệu 16 KB xuống đúng vị trí trên đĩa thì database sẽ rất chậm: đó là ghi ngẫu nhiên. Giải pháp của hầu hết database là **write-ahead logging (WAL)**: ghi một bản ghi mô tả thay đổi vào **log tuần tự** trước, sửa page trong bộ nhớ, còn page dữ liệu thật thì ghi xuống đĩa sau.

```mermaid
flowchart LR
  A[UPDATE] --> B[Sửa page trong buffer pool]
  B --> C[Ghi bản ghi redo vào log buffer]
  C --> D[COMMIT: ghi và fsync redo log]
  D --> E[Trả OK cho client]
  B -.-> F[Page bẩn được flush xuống file dữ liệu sau]
```

Trong InnoDB, các mảnh ghép là:

- **Buffer pool**: vùng nhớ chứa page dữ liệu và page index. Câu `UPDATE` sửa page ở đây, page đó thành "bẩn" (dirty).
- **Redo log**: log tuần tự, mỗi bản ghi có một **LSN** (log sequence number) tăng dần. Khi commit, InnoDB ghi redo log xuống đĩa và fsync (với `innodb_flush_log_at_trx_commit = 1`). Từ MySQL 8.0.30, kích thước redo log chỉnh bằng `innodb_redo_log_capacity`.
- **Checkpoint**: tiến trình nền flush dần các page bẩn xuống file dữ liệu; khi page có LSN nhỏ hơn checkpoint đã nằm an toàn trên đĩa, phần redo log tương ứng được tái sử dụng.
- **Doublewrite buffer**: page 16 KB có thể bị ghi dở nếu mất điện giữa chừng (torn page). InnoDB ghi page vào vùng doublewrite trước, rồi mới ghi vào vị trí thật, để lúc khôi phục luôn có một bản nguyên vẹn.

Khi crash, InnoDB đọc redo log từ checkpoint cuối và **làm lại** (redo) mọi thay đổi chưa kịp xuống file dữ liệu, rồi dùng undo log để **huỷ** (undo) những transaction chưa commit. PostgreSQL làm tương tự với WAL của nó (`pg_wal`), dùng `full_page_writes` thay cho doublewrite.

:::til[Group commit: nhiều transaction chia nhau một lần fsync]{level=senior}
fsync là thao tác đắt (cỡ 0,1 đến vài ms tuỳ ổ). Nếu mỗi commit tự fsync, throughput bị giới hạn bởi số fsync mỗi giây. InnoDB và PostgreSQL đều gom các transaction commit gần như cùng lúc vào **một lần fsync** (group commit), nên khi nhiều kết nối cùng ghi, throughput commit tăng mà vẫn giữ durability đầy đủ. Ở MySQL có binlog, commit đi qua two-phase commit giữa redo log và binlog; `sync_binlog = 1` cộng `innodb_flush_log_at_trx_commit = 1` là cặp cấu hình an toàn cho dữ liệu tiền.
:::

Điểm cần nhớ cho phỏng vấn: **redo log** phục vụ durability (làm lại cái đã commit), **undo log** phục vụ atomicity và MVCC (huỷ cái chưa commit, dựng lại phiên bản cũ). Hai thứ khác nhau, hay bị nói lẫn.

## 3. MVCC trong InnoDB: chuỗi phiên bản trong undo log

MVCC (multi-version concurrency control) cho phép người đọc thấy một **ảnh chụp nhất quán** mà không phải chờ người ghi. InnoDB làm điều đó như sau.

**Mỗi dòng có cột ẩn.** Bản ghi trong clustered index có `DB_TRX_ID` (id của transaction sửa nó gần nhất) và `DB_ROLL_PTR` (con trỏ tới bản ghi undo chứa phiên bản trước). Bảng không có primary key thì còn thêm `DB_ROW_ID`.

**Mỗi lần sửa tạo một bản ghi undo.** Phiên bản mới nhất luôn nằm ngay trong clustered index. Phiên bản cũ không được lưu nguyên dòng, mà được **dựng lại** bằng cách áp ngược các bản ghi undo theo chuỗi `DB_ROLL_PTR`. Nói "một phiên bản của dòng gọi là undo log" (như slide) là chưa chính xác: undo log là **công thức để quay lại** phiên bản trước.

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|roll ptr| U3["undo: v4 về v3 (trx 103)"]
  U3 -->|roll ptr| U2["undo: v3 về v2 (trx 102)"]
  U2 -->|roll ptr| U1["undo: v2 về v1 (trx 101)"]
```

**Read view quyết định phiên bản nào nhìn thấy được.** Khi một consistent read bắt đầu, InnoDB tạo một read view gồm: danh sách transaction đang chạy, id nhỏ nhất trong số đó, và id sẽ cấp tiếp theo. Với mỗi phiên bản, nếu `DB_TRX_ID` là của transaction đã commit **trước** khi read view được tạo (hoặc của chính mình) thì thấy được; nếu không, đi tiếp theo chuỗi undo về phiên bản cũ hơn.

**Read view được tạo lúc nào** là chỗ slide nói hơi gọn ("snapshot tạo khi SELECT"):

- REPEATABLE READ: tạo ở **câu consistent read đầu tiên** của transaction, không phải lúc `START TRANSACTION`. Muốn tạo ngay lúc bắt đầu thì dùng `START TRANSACTION WITH CONSISTENT SNAPSHOT`.
- READ COMMITTED: tạo mới cho **mỗi câu lệnh**.
- Đọc có khoá (`FOR UPDATE`, `FOR SHARE`) và `UPDATE`/`DELETE` thì **không dùng** read view: chúng là *current read*, luôn đọc phiên bản mới nhất đã commit và khoá nó.

:::pitfall[Trong cùng một transaction REPEATABLE READ, SELECT thường và SELECT FOR UPDATE có thể trả hai kết quả khác nhau]{level=senior}
Ở InnoDB RR, `SELECT balance FROM wallet WHERE id = 1` đọc theo read view (ảnh chụp từ câu đọc đầu tiên), còn `SELECT ... FOR UPDATE` hay `UPDATE` là current read, đọc bản mới nhất đã commit. Nếu transaction khác đã commit thay đổi sau khi bạn chụp ảnh, hai câu trong cùng transaction sẽ thấy hai giá trị khác nhau. Trong thí nghiệm ở mục 3.1, cùng một dòng: đọc thường thấy `v = 100000`, đọc `FOR SHARE` thấy `v = 120000`. Vì vậy quyết định nghiệp vụ dựa trên giá trị sẽ ghi lại phải đọc bằng current read (hoặc gói điều kiện vào chính câu `UPDATE`), không đọc bằng `SELECT` thường.
:::

**Purge dọn phiên bản cũ.** Khi transaction đã commit và **không còn read view nào** cần phiên bản cũ nữa, luồng purge nền xoá các bản ghi undo đó (và xoá hẳn các dòng đã bị `DELETE`, vốn chỉ được đánh dấu xoá). Page undo cũng nằm trong buffer pool như page dữ liệu, nên undo phình to thì chiếm chỗ của dữ liệu thật trong bộ nhớ.

### 3.1. History list length: đo cái giá của snapshot cũ

**History list length (HLL)** là số bản ghi undo của các transaction đã commit nhưng chưa được purge. HLL tăng khi có một read view cũ giữ chúng lại. Xem bằng `SHOW ENGINE INNODB STATUS` (dòng `History list length`) hoặc `information_schema.innodb_metrics` với metric `trx_rseg_history_len`.

Thí nghiệm của mình trên MySQL 8.4:

1. Session A mở transaction, đọc dòng `hot` một lần (tạo read view), rồi ngồi chờ.
2. Session B chạy 20.000 câu `UPDATE hot SET v = v + 1`, mỗi câu tự commit.
3. Session A đọc lại dòng đó.

| Thời điểm | HLL | Thời gian một câu đọc dòng `hot` của session A |
| --- | --- | --- |
| Trước thí nghiệm | 46 | 0,43 ms (lần đọc đầu) |
| Sau 20.000 update, A vẫn mở | **20.001** | **26,8 ms** (lần sau 10,5 ms) |
| Cùng lúc, A đọc `FOR SHARE` (bản mới nhất) | | 0,2 ms |
| A commit, vài giây sau | **0** | |

Một câu đọc theo khoá chính trên **một dòng** chậm đi khoảng 60 lần, vì InnoDB phải đi ngược 20.000 bản ghi undo để dựng lại phiên bản mà read view của A được phép thấy. Sách *Efficient MySQL Performance* (Daniel Nichter) có số đo cùng xu hướng: thời gian phản hồi của một truy vấn tăng từ khoảng 0,2 ms khi HLL bằng 0 lên khoảng 8,5 ms khi HLL khoảng 11.500. Không có ngưỡng chung cho mọi hệ thống; thứ nên báo động là **HLL tăng đều không giảm**, vì đó gần như luôn là dấu hiệu có một transaction mở quá lâu.

:::pitfall[Một transaction chỉ đọc vẫn có thể làm chậm cả database]{level=senior}
Nhiều người nghĩ transaction chỉ có `SELECT` thì vô hại. Ở REPEATABLE READ, transaction đó giữ một read view; chừng nào nó còn mở, InnoDB không purge được bất kỳ phiên bản cũ nào mới hơn read view, bất kể bảng nào. HLL tăng, undo chiếm buffer pool, đọc theo snapshot phải đi chuỗi undo dài. Nguồn thường gặp: báo cáo chạy hàng giờ trong một transaction, phiên `mysql` trên máy dev để `BEGIN` rồi quên, hay connection bị leak trong pool vẫn giữ transaction mở. Cảnh báo theo HLL (hoặc theo tuổi transaction già nhất trong `information_schema.innodb_trx`) bắt được loại lỗi này trước khi người dùng thấy chậm.
:::

## 4. MVCC trong PostgreSQL: phiên bản nằm ngay trong bảng

PostgreSQL không có undo log. Mỗi `UPDATE` **ghi một bản sao mới của dòng** (tuple) vào bảng, bản cũ được đánh dấu là đã hết hiệu lực. Mỗi tuple có `xmin` (transaction tạo ra nó) và `xmax` (transaction xoá hoặc thay thế nó, 0 nếu còn sống). Thí nghiệm với extension `pageinspect`:

```sql
SELECT xmin, xmax, ctid, v FROM hot;      -- 832 | 0 | (0,1) | 0
BEGIN; UPDATE hot SET v = 1 WHERE id = 1; COMMIT;   -- transaction 833
SELECT lp, t_xmin, t_xmax, t_ctid FROM heap_page_items(get_raw_page('hot', 0));
--  lp | t_xmin | t_xmax | t_ctid
--   1 |    832 |    833 | (0,2)    <- bản cũ, bị 833 thay thế, trỏ sang bản mới
--   2 |    833 |      0 | (0,2)    <- bản hiện tại
```

Một transaction thấy tuple nếu `xmin` đã commit trước snapshot của nó và `xmax` thì chưa. Tuple chết (dead tuple) được **VACUUM** dọn, thường do autovacuum chạy nền.

Cùng kiểu sự cố như InnoDB: một transaction REPEATABLE READ mở và đứng yên, session khác update 5.000 lần, rồi chạy `VACUUM VERBOSE`:

```text
tuples: 0 removed, 5001 remain, 5000 are dead but not yet removable
```

Truy vấn `pg_stat_activity` chỉ ra thủ phạm qua cột `backend_xmin` (snapshot cũ nhất mà backend đó đang giữ):

```sql
SELECT pid, state, now() - xact_start AS xact_age, backend_xmin, left(query, 40)
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
ORDER BY xact_start;
```

:::tradeoff[Undo log của InnoDB hay phiên bản trong bảng của PostgreSQL]{level=senior}
- **InnoDB (undo log):** bảng chỉ chứa bản mới nhất, nên bảng không phình vì update. Đổi lại, đọc snapshot cũ phải đi chuỗi undo (chậm khi HLL lớn), và **rollback một transaction lớn rất đắt** vì phải áp ngược từng bản ghi undo; kill một transaction đã chạy 1 giờ có thể mất cỡ đó thời gian để rollback.
- **PostgreSQL (tuple trong bảng):** rollback gần như tức thì (chỉ đánh dấu transaction là aborted), đọc phiên bản nào cũng là đọc trực tiếp tuple. Đổi lại, bảng và index **phình** (bloat) theo số update, cần VACUUM chạy đều; id transaction 32 bit nên phải "freeze" tuple cũ để tránh wraparound. Update không đổi cột có index và còn chỗ trong page thì dùng **HOT update** (không phải sửa index), nên `fillfactor` thấp hơn giúp bảng update nhiều.

Cả hai đều chung một kẻ thù: **transaction mở lâu**, vì nó chặn purge (InnoDB) hay chặn VACUUM (PostgreSQL). Cách tìm và xử lý chúng nằm ở [phần 2](/posts/transaction-gay-hai-va-cach-tim).
:::

## Bài tập

### Bài 1: Chạy lại kịch bản isolation level

**Đề (diễn đạt lại):** dựng lại các kịch bản dirty read, non-repeatable read, phantom read cho từng isolation level và quan sát kết quả, thay vì học thuộc bảng.

**Lời giải:** mình mở rộng thêm lost update và write skew, chạy trên cả MySQL lẫn PostgreSQL. Điểm khó là điều phối hai transaction theo đúng thứ tự thời gian, và nhận ra khi một câu **bị chặn** chứ không treo cả chương trình. Mỗi session có một executor một thread; mỗi bước gửi câu lệnh vào executor rồi chờ tối đa 400 ms.

```java
static final class Session implements AutoCloseable {
    final Connection c;
    final ExecutorService ex = Executors.newSingleThreadExecutor();
    Future<?> last = CompletableFuture.completedFuture(null);

    Session(Connection c) { this.c = c; }

    /** Chạy một bước; quá 400 ms chưa xong thì coi như đang chờ lock. */
    String run(String sql) {
        last = ex.submit(() -> exec(sql));
        try { return String.valueOf(last.get(400, TimeUnit.MILLISECONDS)); }
        catch (TimeoutException e) { return "(blocked)"; }
        catch (ExecutionException e) { return "ERROR: " + e.getCause().getMessage(); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return "interrupted"; }
    }

    /** Chờ bước bị chặn trước đó chạy xong (sau khi transaction kia commit/rollback). */
    String awaitLast() throws Exception { return String.valueOf(last.get(10, TimeUnit.SECONDS)); }

    Object exec(String sql) throws SQLException {
        try (Statement st = c.createStatement()) {
            if (!st.execute(sql)) return "ok(" + st.getUpdateCount() + ")";
            try (ResultSet rs = st.getResultSet()) {
                List<String> rows = new ArrayList<>();
                while (rs.next()) rows.add(rs.getString(1));
                return rows;
            }
        }
    }

    @Override public void close() throws Exception { c.rollback(); c.close(); ex.shutdownNow(); }
}

// Kịch bản lost update: cả hai đọc, mỗi bên tính trong ứng dụng rồi ghi
static String lostUpdate(Session t1, Session t2) throws Exception {
    int b1 = firstInt(t1.run("SELECT balance FROM acct WHERE id = 1"));
    int b2 = firstInt(t2.run("SELECT balance FROM acct WHERE id = 1"));
    String w2 = t2.run("UPDATE acct SET balance = " + (b2 + 50) + " WHERE id = 1");
    String c2 = t2.run("COMMIT");
    String w1 = t1.run("UPDATE acct SET balance = " + (b1 + 10) + " WHERE id = 1");
    String c1 = t1.run("COMMIT");
    if (w2.equals("(blocked)")) w2 = t2.awaitLast();
    return "T2 " + w2 + "/" + c2 + ", T1 " + w1 + "/" + c1;
}
```

Mỗi kịch bản chạy bốn lần, mỗi lần với hai connection mới đặt `setTransactionIsolation(...)` và `setAutoCommit(false)`, đặt `innodb_lock_wait_timeout = 2` (MySQL) hoặc `lock_timeout = '2s'` (PostgreSQL) để câu bị chặn không chờ 50 giây. Kết quả là bảng ở mục 1. Điều đáng học nhất không nằm ở các anomaly trong sách mà ở hai dòng cuối: lost update và write skew vượt qua RR của MySQL, và ở SERIALIZABLE hai database "từ chối" theo hai cách khác nhau (deadlock và lỗi serialization), nên code phải retry cả transaction.

### Bài 2: Cảnh báo HLL

**Đề (tự đặt thêm):** khi nào nên báo động về history list length?

**Lời giải:** thu `trx_rseg_history_len` từ `information_schema.innodb_metrics` mỗi 15 giây (mysqld_exporter của Prometheus có sẵn). Hai cảnh báo: (1) HLL vượt mức nền bình thường của hệ thống nhiều lần trong 10 phút liền, (2) tuổi transaction già nhất trong `innodb_trx` vượt ngưỡng (ví dụ 5 phút với OLTP). Cảnh báo thứ hai thường đến trước và chỉ thẳng thủ phạm; cảnh báo thứ nhất bắt cả các trường hợp nhiều transaction vừa vừa chồng lên nhau.

## Câu hỏi phỏng vấn

### Junior

:::interview[Redo log và undo log khác nhau thế nào?]{level=junior}
Redo log ghi lại thay đổi để **làm lại** sau crash những gì đã commit nhưng chưa kịp ghi vào file dữ liệu: phục vụ durability. Undo log ghi cách **quay lại** phiên bản trước: dùng để rollback transaction chưa commit (atomicity) và để dựng phiên bản cũ cho các câu đọc theo snapshot (MVCC).
:::

:::interview[Vì sao database ghi log trước rồi mới ghi file dữ liệu?]{level=junior}
Ghi log là ghi tuần tự vào cuối file, nhanh hơn nhiều so với ghi ngẫu nhiên từng page vào đúng vị trí. Commit chỉ cần log đã nằm an toàn trên đĩa; page dữ liệu được ghi sau theo lô. Khi crash, database đọc log để làm lại phần còn thiếu. Đó là write-ahead logging.
:::

### Mid

:::interview[Read view của InnoDB được tạo khi nào ở REPEATABLE READ và READ COMMITTED?]{level=mid}
RR: ở câu consistent read đầu tiên của transaction (không phải lúc `BEGIN`), dùng cho tới hết transaction; muốn tạo ngay lúc bắt đầu thì `START TRANSACTION WITH CONSISTENT SNAPSHOT`. RC: một read view mới cho mỗi câu lệnh. Đọc có khoá và `UPDATE`/`DELETE` không dùng read view mà đọc bản mới nhất (current read).
:::

:::interview[Vì sao ở MySQL REPEATABLE READ, hai câu đọc cùng một dòng trong một transaction có thể ra hai kết quả?]{level=mid}
Nếu một câu là `SELECT` thường (đọc theo snapshot) còn câu kia là `SELECT ... FOR UPDATE`/`FOR SHARE` (current read, đọc bản mới nhất đã commit). RR chỉ hứa lặp lại được với các consistent read. Vì thế quyết định ghi phải dựa trên current read hoặc nằm ngay trong điều kiện `WHERE` của câu `UPDATE`.
:::

### Senior

:::interview[History list length tăng liên tục. Bạn điều tra thế nào?]{level=senior}
HLL là số bản ghi undo đã commit chưa purge được; tăng liên tục gần như luôn do có read view cũ. Xem `information_schema.innodb_trx` sắp theo `trx_started` để tìm transaction già nhất, nối với processlist và `performance_schema.events_statements_current` để biết connection, host và câu cuối. Nếu là connection leak hay phiên bỏ quên thì kill (chấp nhận thời gian rollback), rồi sửa gốc ở ứng dụng. Nếu không có transaction cũ thì kiểm tra purge có theo kịp tải ghi không (`innodb_purge_threads`). Sau đó thêm cảnh báo theo HLL và tuổi transaction.
:::

:::interview[So sánh MVCC của InnoDB và PostgreSQL, và hệ quả vận hành của mỗi cách.]{level=senior}
InnoDB giữ bản mới nhất trong clustered index, phiên bản cũ dựng lại từ undo log; bảng không phình, nhưng snapshot cũ đọc chậm khi chuỗi undo dài và rollback transaction lớn rất lâu. PostgreSQL ghi tuple mới cho mỗi update, đánh dấu bằng `xmin`/`xmax`; rollback tức thì, nhưng bảng và index phình, phụ thuộc VACUUM, cần freeze để tránh wraparound, và nên tận dụng HOT update. Cả hai đều bị transaction mở lâu làm hại vì nó chặn việc dọn phiên bản cũ.
:::

:::interview[Bạn chọn SERIALIZABLE trên PostgreSQL cho một nghiệp vụ. Ứng dụng phải chuẩn bị gì?]{level=senior}
SSI không chặn mà huỷ transaction khi phát hiện xung đột, với SQLState `40001`, có khi ngay ở câu `COMMIT`. Ứng dụng cần vòng retry bọc **ngoài** ranh giới transaction, có giới hạn số lần và backoff ngẫu nhiên; thân transaction phải chạy lại được an toàn (không gửi email, không gọi API bên trong). Giữ transaction ngắn để giảm xác suất xung đột, và để các transaction chỉ đọc khai báo `READ ONLY` (hoặc `DEFERRABLE` cho báo cáo dài) để giảm báo động giả.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| write-ahead logging | /raɪt əˈhed ˈlɑː.ɡɪŋ/ | ghi log trước khi ghi dữ liệu | "Write-ahead logging turns random writes into sequential ones at commit time." |
| redo log | /ˈriː.duː lɑːɡ/ | log làm lại | "After a crash, InnoDB replays the redo log from the last checkpoint." |
| undo log | /ˈʌn.duː lɑːɡ/ | log quay lại | "Old row versions are rebuilt from the undo log." |
| checkpoint | /ˈtʃek.pɔɪnt/ | điểm đã flush xuống đĩa | "Pages older than the checkpoint are already on disk." |
| read view | /riːd vjuː/ | ảnh chụp dùng để đọc (InnoDB) | "In repeatable read, the read view is created at the first consistent read." |
| consistent read | /kənˈsɪs.tənt riːd/ | đọc theo snapshot | "A plain SELECT is a consistent read and takes no row locks." |
| current read | /ˈkɝː.ənt riːd/ | đọc bản mới nhất, có khoá | "SELECT FOR UPDATE is a current read, so it ignores the snapshot." |
| purge | /pɝːdʒ/ | dọn phiên bản cũ | "Purge can't remove undo records that an old read view still needs." |
| history list length | /ˈhɪs.tər.i lɪst leŋθ/ | số undo chưa dọn | "A growing history list length usually means a transaction was left open." |
| dead tuple | /ded ˈtuː.pəl/ | dòng chết (PostgreSQL) | "VACUUM reported five thousand dead tuples that were not yet removable." |
| bloat | /bloʊt/ | phình to | "Frequent updates cause table bloat if autovacuum can't keep up." |
| group commit | /ɡruːp kəˈmɪt/ | gom nhiều commit vào một fsync | "Group commit lets many transactions share one fsync." |
| serialization failure | /ˌsɪr.i.ə.ləˈzeɪ.ʃən ˈfeɪl.jɚ/ | lỗi tuần tự hoá | "Under SSI, a serialization failure means you retry the whole transaction." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
