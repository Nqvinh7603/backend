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
- REPEATABLE READ của InnoDB **không** chặn lost update; của PostgreSQL thì có (báo lỗi để retry).
- SERIALIZABLE: MySQL khoá dòng đọc (dễ deadlock), PostgreSQL dùng SSI (huỷ một bên); cả hai cần retry.
- Redo log làm lại cái đã commit (durability); undo log huỷ cái chưa commit, dựng bản cũ (atomicity, MVCC).
- Read view ở RR tạo ở câu đọc đầu tiên, không phải lúc `BEGIN`; `FOR UPDATE`/`UPDATE` đọc bản mới nhất.
- InnoDB giữ bản cũ trong undo log; PostgreSQL giữ ngay trong bảng (cần VACUUM).
- Bẫy số 1: transaction mở lâu, kể cả chỉ đọc, chặn dọn bản cũ; 20.000 bản chưa dọn làm một câu đọc chậm ~60 lần.

**Hình dung:** bảng là trang hiện tại của tài liệu, undo log là lịch sử chỉnh sửa; còn người đọc bản cũ thì không ai được xoá lịch sử.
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

## 1. Chạy lại bốn isolation level

**Ý chính:** bảng trong sách là chuẩn SQL; chạy thật thấy khác ở READ UNCOMMITTED, lost update ở RR và cách SERIALIZABLE từ chối.

| Anomaly | Hai transaction chạy chen nhau thì |
| --- | --- |
| **Dirty read** | Đọc được dữ liệu người khác chưa commit |
| **Non-repeatable read** | Đọc một dòng hai lần, ra hai giá trị |
| **Phantom** | Đếm hai lần, lần sau có thêm dòng người khác vừa insert |
| **Lost update** | Hai bên cùng đọc, tính trong app rồi ghi, bên sau đè mất bên trước |
| **Write skew** | Đọc cùng dữ liệu rồi ghi hai dòng khác nhau, gộp lại phá một quy tắc |

Đo trên Docker (MySQL 8.4.11, PostgreSQL 16.14), JDK 21, hai connection chạy xen kẽ.

| Chỗ khác lý thuyết | MySQL 8.4 (InnoDB) | PostgreSQL 16 |
| --- | --- | --- |
| READ UNCOMMITTED | dirty read thật: T2 thấy 0 | chạy như READ COMMITTED: T2 thấy 100 |
| Lost update ở RR | **không chặn**: mất +50 | T1 lỗi `could not serialize access due to concurrent update` |
| Write skew ở RU, RC, RR | không chặn: còn 0 người trực | không chặn: còn 0 người trực |
| SERIALIZABLE | đọc thành khoá, kết thúc bằng **deadlock** | SSI: không ai chờ, một bên bị huỷ |

:::pitfall[SERIALIZABLE của MySQL và PostgreSQL chạy theo hai cơ chế khác nhau]{level=senior}
InnoDB khoá mọi dòng đọc (deadlock), PostgreSQL dùng SSI huỷ một bên (SQLState `40001`): cả hai đều **phải retry cả transaction**.
:::

Tiền đúng nhờ `UPDATE` nguyên tử, khoá dòng hoặc version, không nhờ isolation level ([phần 4](/posts/optimistic-va-pessimistic-locking)).

::::deep[Bảng đo đầy đủ: 5 anomaly × 4 level trên MySQL 8.4 và PostgreSQL 16]
Dữ liệu: bảng `acct` có 3 dòng, mỗi dòng `balance = 100`, hai dòng có `on_call = TRUE`. Code ở Bài tập 1. Câu nào quá 400 ms chưa xong thì ghi nhận là "bị chặn" (đang chờ lock).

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

Ví dụ quy tắc của write skew: "luôn có ít nhất một bác sĩ trực".

**SERIALIZABLE chi tiết.** Câu "SERIALIZABLE khoá mọi dòng nó đọc" chỉ đúng với **InnoDB**. Khi tắt autocommit, mọi `SELECT` thường bị đổi ngầm thành `SELECT ... FOR SHARE`, nên người ghi phải chờ người đọc. Trong thí nghiệm, lost update và write skew ở đây kết thúc bằng **deadlock** (cả hai giữ khoá S, cả hai xin khoá X). PostgreSQL dùng **Serializable Snapshot Isolation (SSI)**: không ai bị chặn, database theo dõi quan hệ đọc/ghi và **huỷ** một bên khi thấy vòng phụ thuộc. "SERIALIZABLE hiếm khi dùng" đúng hơn với MySQL; với PostgreSQL, SSI + retry hợp lý cho write skew khó khoá tường minh.

**Lost update và READ COMMITTED.** Lost update ở RR của InnoDB là câu phỏng vấn senior kinh điển. "Dùng READ COMMITTED cho hệ thống tài chính" chỉ đúng một nửa: tiền vẫn mất nếu code đọc-tính-ghi trong ứng dụng. Phần 4 đo chuyện này trên bài đặt vé.

:::pitfall[READ UNCOMMITTED không phải "chế độ nhanh" cho hệ thống ghi log]{level=mid}
Gợi ý hay gặp: dùng READ UNCOMMITTED cho hệ thống ghi log vì "ưu tiên tốc độ". Lập luận này sai ở hai chỗ.

- Với MVCC, ở RC/RR người đọc vốn **không chặn** người ghi và ngược lại. Bỏ qua phiên bản đã commit không làm insert nhanh hơn. Thứ làm log chậm là fsync, index và kích thước transaction.
- PostgreSQL **không có** READ UNCOMMITTED thật: đặt RU vẫn chạy như READ COMMITTED.

RU chỉ có chỗ dùng hẹp, ví dụ xem tiến độ một batch trên MySQL mà chấp nhận số liệu có thể bị rollback.
:::
::::

## 2. Đường đi của một lần ghi: write-ahead logging

**Ý chính:** commit chỉ cần ghi nối vào log tuần tự và fsync; page dữ liệu xuống đĩa sau (WAL).

Ghi page 16 KB đúng chỗ mỗi lần commit là ghi ngẫu nhiên, rất chậm; ghi nối vào log thì nhanh.

```mermaid
flowchart LR
  A[UPDATE] --> B[Sửa page trong buffer pool]
  B --> C[Ghi bản ghi redo vào log buffer]
  C --> D[COMMIT: ghi và fsync redo log]
  D --> E[Trả OK cho client]
  B -.-> F[Page bẩn được flush xuống file dữ liệu sau]
```

| Thành phần | Vai trò |
| --- | --- |
| **Buffer pool** | Vùng nhớ chứa page dữ liệu và index; `UPDATE` sửa ở đây, page thành "bẩn" (dirty) |
| **Redo log** | Log tuần tự, ghi và fsync khi commit (với `innodb_flush_log_at_trx_commit = 1`) |
| **Khi crash** | **Làm lại** redo chưa xuống file dữ liệu, rồi dùng undo **huỷ** transaction chưa commit; PostgreSQL làm tương tự với WAL (`pg_wal`) |

::::deep[Bên trong InnoDB: LSN, checkpoint, doublewrite và group commit]
Redo log và undo log hay bị nói lẫn. WAL giống người bán hàng ghi sổ mỗi đơn trước, cuối ngày mới sắp lại kho: mất điện thì đọc sổ là biết cần làm lại gì.

- **LSN** (log sequence number): số tăng dần gắn với mỗi bản ghi redo. Từ MySQL 8.0.30, kích thước redo log chỉnh bằng `innodb_redo_log_capacity`.
- **Checkpoint**: tiến trình nền flush dần page bẩn xuống file dữ liệu. Page có LSN nhỏ hơn checkpoint đã an toàn trên đĩa, nên phần redo log tương ứng được tái sử dụng. Khi crash, InnoDB đọc redo log **từ checkpoint cuối**.
- **Doublewrite buffer**: page 16 KB có thể bị ghi dở khi mất điện (torn page). InnoDB ghi page vào vùng doublewrite trước, rồi mới ghi vào vị trí thật, để lúc khôi phục luôn có một bản nguyên vẹn. PostgreSQL dùng `full_page_writes` thay cho doublewrite.

:::til[Group commit: nhiều transaction chia nhau một lần fsync]{level=senior}
fsync là thao tác đắt (cỡ 0,1 đến vài ms tuỳ ổ). Nếu mỗi commit tự fsync, throughput bị giới hạn bởi số fsync mỗi giây. InnoDB và PostgreSQL đều gom các transaction commit gần như cùng lúc vào **một lần fsync** (group commit), nên throughput tăng mà vẫn giữ durability.

Ở MySQL có binlog, commit đi qua two-phase commit giữa redo log và binlog. `sync_binlog = 1` cộng `innodb_flush_log_at_trx_commit = 1` là cặp cấu hình an toàn cho dữ liệu tiền.
:::
::::

## 3. MVCC trong InnoDB: chuỗi phiên bản trong undo log

**Ý chính:** dòng trong bảng luôn là bản mới nhất; bản cũ dựng lại bằng chuỗi undo, read view quyết định câu đọc thấy bản nào.

**MVCC** (multi-version concurrency control): giữ nhiều phiên bản để người đọc không chờ người ghi.

| Thành phần | Là gì |
| --- | --- |
| `DB_TRX_ID` | Cột ẩn: id transaction sửa dòng gần nhất |
| `DB_ROLL_PTR` | Cột ẩn: trỏ tới bản ghi undo chứa phiên bản trước |
| Bản ghi undo | **Công thức để quay lại** bản trước (như Ctrl+Z), không phải nguyên dòng |

```mermaid
flowchart LR
  R["Clustered index: v4 (trx 104)"] -->|roll ptr| U3["undo: v4 về v3 (trx 103)"]
  U3 -->|roll ptr| U2["undo: v3 về v2 (trx 102)"]
  U2 -->|roll ptr| U1["undo: v2 về v1 (trx 101)"]
```

**Read view** là ảnh chụp để đọc: bản thấy được nếu `DB_TRX_ID` đã commit **trước** khi read view tạo (hoặc là của mình); không thì đi tiếp về bản cũ hơn.

| Câu đọc | Read view tạo lúc |
| --- | --- |
| REPEATABLE READ | **Câu consistent read đầu tiên**, không phải `START TRANSACTION` |
| READ COMMITTED | Mỗi câu lệnh |
| `FOR UPDATE`, `FOR SHARE`, `UPDATE`, `DELETE` | Không dùng: *current read*, đọc bản mới nhất đã commit và khoá |

:::pitfall[Trong cùng một transaction REPEATABLE READ, SELECT thường và SELECT FOR UPDATE có thể trả hai kết quả khác nhau]{level=senior}
Thí nghiệm mục 3.1: đọc thường thấy `v = 100000`, `FOR SHARE` thấy `v = 120000`; giá trị sẽ ghi lại phải đọc bằng current read.
:::

**Purge** dọn bản ghi undo khi không còn read view nào cần, và xoá hẳn dòng đã `DELETE`.

::::deep[Cột ẩn, read view và purge chi tiết]
- Bảng không có primary key thì có thêm `DB_ROW_ID`.
- Phiên bản cũ được dựng lại bằng cách đi theo chuỗi `DB_ROLL_PTR` và áp ngược từng bản ghi undo. Câu hay gặp "một phiên bản của dòng gọi là undo log" là chưa chính xác.
- Read view gồm danh sách transaction đang chạy, id nhỏ nhất trong đó và id sẽ cấp tiếp theo. Hay được nói gọn là "snapshot tạo khi SELECT". Muốn tạo ngay thì dùng `START TRANSACTION WITH CONSISTENT SNAPSHOT`.
- Ở InnoDB RR, `SELECT balance FROM wallet WHERE id = 1` đọc theo read view, còn `SELECT ... FOR UPDATE` hay `UPDATE` đọc bản mới nhất đã commit. Nếu transaction khác commit sau khi bạn chụp ảnh, hai câu trong cùng transaction thấy hai giá trị khác nhau. Có thể gói điều kiện vào chính câu `UPDATE`.
- Dòng đã `DELETE` vốn chỉ được đánh dấu. Page undo nằm trong buffer pool, nên undo phình to thì chiếm chỗ của dữ liệu thật.
::::

### 3.1. History list length: đo cái giá của snapshot cũ

**Ý chính:** HLL là số bản ghi undo đã commit chưa purge; tăng đều không giảm gần như luôn là có transaction mở quá lâu.

Xem bằng `SHOW ENGINE INNODB STATUS` (dòng `History list length`) hoặc metric `trx_rseg_history_len` trong `information_schema.innodb_metrics`. Thí nghiệm: A đọc dòng `hot` rồi ngồi chờ, B chạy 20.000 `UPDATE` tự commit.

| Thời điểm | HLL | Một câu đọc dòng `hot` của A |
| --- | --- | --- |
| Trước thí nghiệm | 46 | 0,43 ms |
| Sau 20.000 update, A vẫn mở | **20.001** | **26,8 ms** (lần sau 10,5 ms) |
| Cùng lúc, A đọc `FOR SHARE` (bản mới nhất) | | 0,2 ms |
| A commit, vài giây sau | **0** | |

Đọc **một dòng** chậm ~60 lần vì phải đi ngược 20.000 bản ghi undo.

:::pitfall[Một transaction chỉ đọc vẫn có thể làm chậm cả database]{level=senior}
Read view của nó chặn purge ở **mọi bảng**; cảnh báo theo HLL hoặc tuổi transaction già nhất trong `information_schema.innodb_trx`.
:::

::::deep[Thí nghiệm HLL, số đo từ sách và nguồn transaction mở lâu]
1. Session A mở transaction, đọc dòng `hot` một lần (tạo read view), rồi ngồi chờ.
2. Session B chạy 20.000 câu `UPDATE hot SET v = v + 1`, mỗi câu tự commit.
3. Session A đọc lại dòng đó, theo snapshot và theo `FOR SHARE`.

Câu đọc theo khoá chính; InnoDB phải dựng lại phiên bản mà read view của A được thấy.

Sách *Efficient MySQL Performance* (Daniel Nichter) có số đo cùng xu hướng: thời gian phản hồi của một truy vấn tăng từ khoảng 0,2 ms khi HLL bằng 0 lên khoảng 8,5 ms khi HLL khoảng 11.500.

Không có ngưỡng HLL chung cho mọi hệ thống. Thứ nên báo động là **HLL tăng đều không giảm**.

Transaction chỉ có `SELECT` ở REPEATABLE READ vẫn giữ một read view. Chừng nào nó còn mở, InnoDB không purge được phiên bản cũ nào mới hơn read view đó. HLL tăng, undo chiếm buffer pool, đọc snapshot đi chuỗi undo dài. Nguồn thường gặp: báo cáo chạy hàng giờ trong một transaction, phiên `mysql` trên máy dev `BEGIN` rồi quên, connection bị leak trong pool. Cảnh báo bắt được lỗi này trước khi người dùng thấy chậm.
::::

## 4. MVCC trong PostgreSQL: phiên bản nằm ngay trong bảng

**Ý chính:** không có undo log; mỗi `UPDATE` ghi bản mới ngay trong bảng, bản cũ chờ VACUUM, và snapshot cũ chặn VACUUM như chặn purge.

| Khái niệm | Nghĩa |
| --- | --- |
| **Tuple** | Một phiên bản của dòng nằm trong bảng |
| **`xmin`** / **`xmax`** | Transaction tạo / xoá hoặc thay thế tuple (0 nếu còn sống) |
| Thấy được khi | `xmin` đã commit trước snapshot và `xmax` thì chưa |
| **Dead tuple** | Bản cũ không còn ai cần; **VACUUM** (thường là autovacuum) dọn |

Transaction RR đứng yên, session khác update 5.000 lần: `VACUUM VERBOSE` báo 5.000 tuple chết "but not yet removable". Tìm thủ phạm qua `backend_xmin` của `pg_stat_activity`:

```sql
SELECT pid, state, now() - xact_start AS xact_age, backend_xmin, left(query, 40)
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid()
ORDER BY xact_start;
```

:::tradeoff[Undo log của InnoDB hay phiên bản trong bảng của PostgreSQL]{level=senior}
| | InnoDB (undo log) | PostgreSQL (tuple trong bảng) |
| --- | --- | --- |
| Bảng | Chỉ bản mới nhất, không phình vì update | Bảng và index **phình** (bloat), cần VACUUM đều |
| Đọc bản cũ | Đi chuỗi undo, chậm khi HLL lớn | Đọc thẳng tuple |
| Rollback lớn | **Rất đắt**: kill transaction chạy 1 giờ có thể mất cỡ đó | Gần như tức thì (đánh dấu aborted) |

Kẻ thù chung: **transaction mở lâu**. [Phần 2](/posts/transaction-gay-hai-va-cach-tim) dùng điều này để tìm và sửa bốn kiểu transaction có vấn đề.
:::

::::deep[pageinspect, VACUUM VERBOSE, freeze và HOT update]
`backend_xmin` là snapshot cũ nhất mà backend đang giữ. Xem trực tiếp hai tuple của cùng một dòng bằng extension `pageinspect`:

```sql
SELECT xmin, xmax, ctid, v FROM hot;      -- 832 | 0 | (0,1) | 0
BEGIN; UPDATE hot SET v = 1 WHERE id = 1; COMMIT;   -- transaction 833
SELECT lp, t_xmin, t_xmax, t_ctid FROM heap_page_items(get_raw_page('hot', 0));
--  lp | t_xmin | t_xmax | t_ctid
--   1 |    832 |    833 | (0,2)    <- bản cũ, bị 833 thay thế, trỏ sang bản mới
--   2 |    833 |      0 | (0,2)    <- bản hiện tại
```

Output `VACUUM VERBOSE` khi transaction RR cũ còn mở, sau 5.000 update:

```text
tuples: 0 removed, 5001 remain, 5000 are dead but not yet removable
```

- Rollback ở InnoDB đắt vì phải áp ngược từng bản ghi undo.
- Id transaction 32 bit nên PostgreSQL phải "freeze" tuple cũ để tránh wraparound.
- Update không đổi cột có index và còn chỗ trong page dùng **HOT update** (không sửa index), nên `fillfactor` thấp giúp bảng update nhiều.
- Transaction mở lâu chặn purge (InnoDB) hay VACUUM (PostgreSQL); phần 2 nói về các kiểu trong production.
::::

## Bài tập

### Bài 1: Chạy lại kịch bản isolation level

**Đề:** dựng lại các kịch bản dirty read, non-repeatable read, phantom read cho từng isolation level và quan sát kết quả, thay vì học thuộc bảng.

::::deep[Lời giải Bài 1: điều phối hai transaction bằng Java]
Mình mở rộng thêm lost update và write skew, chạy trên cả MySQL lẫn PostgreSQL. Điểm khó là điều phối hai transaction đúng thứ tự thời gian, và nhận ra khi một câu **bị chặn** mà không treo cả chương trình. Mỗi session có một executor một thread; mỗi bước gửi câu lệnh vào executor rồi chờ tối đa 400 ms.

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

Mỗi kịch bản chạy bốn lần, mỗi lần với hai connection mới đặt `setTransactionIsolation(...)` và `setAutoCommit(false)`. Đặt `innodb_lock_wait_timeout = 2` (MySQL) hoặc `lock_timeout = '2s'` (PostgreSQL) để câu bị chặn không chờ 50 giây. Kết quả là bảng ở mục 1.

Điều đáng học nhất nằm ở hai dòng cuối: lost update và write skew vượt qua RR của MySQL. Ở SERIALIZABLE, hai database "từ chối" theo hai cách khác nhau (deadlock và lỗi serialization), nên code phải retry cả transaction.
::::

### Bài 2: Cảnh báo HLL

**Đề (tự đặt thêm):** khi nào nên báo động về history list length?

**Lời giải:** thu `trx_rseg_history_len` từ `information_schema.innodb_metrics` mỗi 15 giây (mysqld_exporter của Prometheus có sẵn). Đặt hai cảnh báo:

1. HLL vượt mức nền bình thường của hệ thống nhiều lần, trong 10 phút liền.
2. Tuổi transaction già nhất trong `innodb_trx` vượt ngưỡng (ví dụ 5 phút với OLTP).

Cảnh báo 2 thường đến trước và chỉ thẳng thủ phạm. Cảnh báo 1 bắt cả trường hợp nhiều transaction vừa vừa chồng lên nhau.

## Ghi nhớ

- [ ] Giải thích được vì sao REPEATABLE READ của InnoDB để mất update còn của PostgreSQL thì báo lỗi.
- [ ] Biết SERIALIZABLE ở MySQL và PostgreSQL từ chối theo hai cách, và vì sao cần retry cả transaction.
- [ ] Phân biệt được redo log và undo log, mỗi cái phục vụ chữ nào trong ACID.
- [ ] Biết read view được tạo lúc nào ở RR và RC, và khi nào một câu đọc bỏ qua read view.
- [ ] Giải thích được vì sao một transaction chỉ đọc mở lâu làm chậm cả database, và đo nó bằng gì.
- [ ] So sánh được undo log của InnoDB với tuple trong bảng của PostgreSQL: rollback, bloat, VACUUM.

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
