---
title: "Lock trong InnoDB: từ global lock tới gap lock, đọc bằng data_locks"
description: "Bài toán chuyển tiền bị âm số dư, các loại lock của MySQL từ global tới row (intention, AUTO-INC, record, gap, next-key, insert intention), và performance_schema.data_locks cho từng kiểu câu lệnh ở REPEATABLE READ và READ COMMITTED, đo trên MySQL 8.4."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [innodb-locks, data-locks, gap-lock, intention-lock, lock-contention]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · **3. Lock trong InnoDB** · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

Transaction lo tính nguyên tử và cách một đơn vị công việc nhìn dữ liệu. Nhưng khi hai request cùng sửa **một** thứ, thứ quyết định kết quả đúng hay sai là **thứ tự**, và đó là việc của lock. Bài này:

1. Bắt đầu từ một bài toán chuyển tiền bị âm số dư.
2. Đi qua các loại lock của MySQL InnoDB, từ khoá cả instance tới khoá một bản ghi index.
3. Đọc `performance_schema.data_locks` để **thấy** từng câu lệnh khoá gì, ở REPEATABLE READ và READ COMMITTED.
4. Lock contention: vì sao một dòng nóng giới hạn throughput.

[Phần 4](/posts/optimistic-va-pessimistic-locking) dùng những hiểu biết này để so sánh pessimistic, optimistic, conditional update và Redis lock bằng số đo trên bài tập đặt vé.

Mọi thí nghiệm chạy trên MySQL 8.4.11 trong Docker. Nên đọc trước: [transaction, isolation level và locking](/posts/transaction-isolation-locking) (S/X lock, gap lock, deadlock cơ bản) và [phần 1](/posts/transaction-ben-trong-mvcc-undo-log) của cụm (consistent read và current read).

## 1. Bài toán: chuyển tiền làm số dư âm

Tài khoản A có 50. Hai yêu cầu tới gần như cùng lúc: A chuyển cho B 30, A chuyển cho C 40. Ràng buộc nghiệp vụ: số dư không được âm. Code "hiển nhiên" là đọc số dư, kiểm tra, rồi trừ:

```mermaid
sequenceDiagram
  participant R1 as Request A→B 30
  participant DB as account A
  participant R2 as Request A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  Note over R1: 50 >= 30, cho qua
  Note over R2: 50 >= 40, cho qua
  R1->>DB: UPDATE amount = amount - 30 (20)
  R2->>DB: UPDATE amount = amount - 40 (-20)
```

Cả hai kiểm tra đều đúng **tại thời điểm đọc**, nhưng tổ hợp thì sai. Đây là race condition kiểu check-then-act: không phải lost update (câu `amount = amount - x` không ghi đè giá trị của nhau), mà là quyết định dựa trên một giá trị đã cũ. Bọc cả hai bước trong transaction cũng không cứu được: ở REPEATABLE READ, `SELECT` thường đọc snapshot và không khoá gì.

Có ba cách sửa, đi từ rẻ tới đắt:

```sql
-- 1. Gộp kiểm tra vào câu ghi: một câu, nguyên tử
UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30;
-- affected rows = 0 nghĩa là không đủ tiền

-- 2. Pessimistic: khoá dòng ngay khi đọc (exclusive lock)
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR UPDATE;   -- request kia chờ ở đây
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;

-- 3. Optimistic: không khoá khi đọc, phát hiện xung đột khi ghi
UPDATE account SET amount = 20, version = version + 1 WHERE id = 'A' AND version = 7;
```

Slide hỏi: "dùng loại lock nào để giải bài này?". Trả lời: **exclusive lock** (`FOR UPDATE`), và vì điều kiện là khoá chính nên đó là **record lock** trên đúng một bản ghi. Mục 3 sẽ cho thấy điều đó bằng output của `data_locks`.

## 2. Các loại lock trong MySQL

### 2.1. Theo thao tác: shared, exclusive và intention

- **Shared (S)**: khoá để đọc. Nhiều transaction cùng giữ S trên một dòng được. Lấy bằng `SELECT ... FOR SHARE`.
- **Exclusive (X)**: khoá để sửa. Chỉ một transaction giữ, chặn cả S lẫn X của người khác. Lấy bằng `SELECT ... FOR UPDATE`, `UPDATE`, `DELETE`.

Lưu ý: "chặn đọc" ở đây là chặn **đọc có khoá**. `SELECT` thường vẫn đọc được dòng đang bị X lock nhờ MVCC.

Trên mức bảng còn có **intention lock**: trước khi khoá một dòng, transaction đặt IS hoặc IX lên **bảng** để báo "tôi sắp khoá vài dòng ở mức S/X". Mục đích: lệnh khoá cả bảng (`LOCK TABLES ... WRITE`) chỉ cần nhìn intention lock là biết có xung đột, không phải quét từng dòng.

| Đang giữ \ Xin | IS | IX | S (bảng) | X (bảng) |
| --- | --- | --- | --- | --- |
| IS | được | được | được | chặn |
| IX | được | được | chặn | chặn |
| S (bảng) | được | chặn | được | chặn |
| X (bảng) | chặn | chặn | chặn | chặn |

Hai intention lock không bao giờ chặn nhau: nghìn transaction cùng IX trên một bảng vẫn chạy song song, xung đột thật diễn ra ở mức dòng.

### 2.2. Theo phạm vi: từ instance tới bản ghi

| Mức | Ví dụ | Khi nào gặp |
| --- | --- | --- |
| Global | `FLUSH TABLES WITH READ LOCK` | Công cụ backup cần một điểm nhất quán; chặn mọi thao tác ghi trên cả instance |
| Bảng | `LOCK TABLES t READ/WRITE`, metadata lock (MDL), intention lock | MDL: `ALTER TABLE` chờ mọi transaction đang dùng bảng |
| AUTO-INC | Khoá đặc biệt khi cấp giá trị `AUTO_INCREMENT` | Insert hàng loạt |
| Dòng | Record, gap, next-key, insert intention | Mọi `UPDATE`, `DELETE`, đọc có khoá, `INSERT` |

:::til[MySQL 8 có `LOCK INSTANCE FOR BACKUP` nhẹ hơn khoá global]{level=senior}
`FLUSH TABLES WITH READ LOCK` chặn **mọi** thao tác ghi trên instance, và nếu đang có một truy vấn dài chạy thì nó phải chờ, trong lúc đó các câu ghi mới xếp hàng sau nó: cả hệ thống đứng. MySQL 8.0 thêm `LOCK INSTANCE FOR BACKUP`, chỉ chặn DDL và vài thao tác quản trị, vẫn cho DML chạy, đủ cho backup kiểu hot như MySQL Enterprise Backup hay Percona XtraBackup. Với `mysqldump`, dùng `--single-transaction` để lấy snapshot nhất quán bằng MVCC thay vì khoá.
:::

**AUTO-INC lock** đã được cải tiến nhiều (slide có ghi chú này). Tham số `innodb_autoinc_lock_mode`:

- `0` (traditional): khoá mức bảng tới hết câu `INSERT`, các insert đồng thời xếp hàng.
- `1` (consecutive): insert đơn giản chỉ giữ mutex rất ngắn; insert hàng loạt không biết trước số dòng (`INSERT ... SELECT`) vẫn khoá bảng.
- `2` (interleaved): **mặc định từ MySQL 8.0** (mình kiểm tra trên 8.4: giá trị 2). Không khoá bảng; id của các insert hàng loạt chạy song song có thể xen kẽ nhau. An toàn vì binlog mặc định là `ROW`.

Ở mọi mode, id bị cấp cho một insert đã rollback sẽ không được dùng lại, nên dãy id có lỗ là bình thường.

**Row lock** là phần quan trọng nhất cho ứng dụng:

| Lock | Tên trong `data_locks` | Khoá khoảng trống? | Ý nghĩa |
| --- | --- | --- | --- |
| Record lock | `X,REC_NOT_GAP` | Không | Khoá đúng một bản ghi index |
| Gap lock | `X,GAP` | Có | Khoá khoảng trống **trước** một bản ghi, chặn insert vào đó |
| Next-key lock | `X` | Có | Bản ghi + khoảng trống trước nó |
| Insert intention | `X,GAP,INSERT_INTENTION` | (đợi gap) | Xin chèn vào một khoảng; chặn bởi gap/next-key của người khác |

## 3. Đọc `performance_schema.data_locks`

Đừng đoán, hãy xem. Mỗi thí nghiệm: mở transaction, chạy một câu, đọc `data_locks`, rollback.

```sql
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'account_balance';
```

Bảng thử nghiệm: `account_balance(account_number PK, owner_id, balance, note)` có index phụ `idx_owner(owner_id)`, gồm 4 dòng với `account_number` = 1, 2, 5, 9 (`owner_id` lần lượt 10, 20, 20, 30). Cột `note` không có index.

| Câu lệnh | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `UPDATE ... WHERE account_number = 2` | `X,REC_NOT_GAP` trên 2 | như RR |
| `UPDATE ... WHERE account_number BETWEEN 2 AND 5` | `X,REC_NOT_GAP` trên 2, `X` (next-key) trên 5 | `X,REC_NOT_GAP` trên 2 và 5 |
| `UPDATE ... WHERE owner_id = 20` (index phụ) | `idx_owner`: `X` trên (20,2), (20,5), `X,GAP` trên (30,9); `PRIMARY`: `REC_NOT_GAP` trên 2, 5 | `REC_NOT_GAP` trên (20,2), (20,5) và PK 2, 5 |
| `UPDATE ... WHERE note = 'c'` (không index) | `X` trên **cả 4 dòng** + `supremum pseudo-record` | chỉ `REC_NOT_GAP` trên 5 |
| `SELECT ... WHERE account_number = 4 FOR UPDATE` (không tồn tại) | `X,GAP` trên 5 | không khoá dòng nào |

Mọi trường hợp đều có thêm một dòng `TABLE ... IX`: intention lock ở mục 2.1.

Đọc bảng này:

- **Khoá chính, so sánh bằng**: chỉ một record lock, ở cả hai level. Đây là trường hợp rẻ nhất, và là câu trả lời "record lock" cho bài chuyển tiền.
- **Khoảng trên khoá chính, RR**: next-key lock trên 5 khoá cả khoảng (2, 5), nên không ai chèn được dòng 3 hay 4. Mình thử: trong lúc transaction trên còn mở, `INSERT ... VALUES (4, ...)` ở session khác chờ với lock `X,GAP,INSERT_INTENTION` trạng thái `WAITING` trên bản ghi 5, còn `INSERT ... VALUES (7, ...)` chạy ngay.
- **Index phụ không unique, RR**: hai bộ khoá (trên index phụ và trên khoá chính), cộng một gap lock chặn insert `owner_id` từ 20 tới 30.
- **Không có index, RR**: khoá mọi dòng đã quét, tức là cả bảng, kể cả "supremum" (khoảng sau dòng cuối). RC thì InnoDB nhả ngay các dòng không khớp `WHERE`.

:::pitfall[`FOR SHARE` không đủ cho kiểu "đọc, kiểm tra, rồi ghi"]{level=mid}
Nghe có vẻ hợp lý: đọc số dư bằng `SELECT ... FOR SHARE` để không ai sửa trong lúc mình kiểm tra, rồi `UPDATE`. Nhưng S lock tương thích với S lock, nên hai request chuyển tiền cùng lấy được S trên tài khoản A, cùng kiểm tra thấy đủ tiền, rồi cùng xin X để ghi: mỗi bên chờ bên kia nhả S, InnoDB phát hiện deadlock và rollback một bên. Mình chạy lại trên MySQL 8.4: session thứ hai nhận lỗi 1213. Khi đọc để **quyết định ghi**, dùng `FOR UPDATE` (X ngay từ đầu, người sau chờ) hoặc gộp điều kiện vào chính câu `UPDATE`.
:::

:::pitfall[Sơ đồ khoá khoảng trong nhiều tài liệu không còn đúng với MySQL 8.4]{level=senior}
Nhiều tài liệu (gồm sơ đồ trong slide, lấy từ sách *Efficient MySQL Performance*) vẽ câu `UPDATE ... WHERE account_number BETWEEN 2 AND 5` ở RR khoá thêm **next-key lock trên bản ghi kế tiếp sau khoảng** (hoặc trên supremum nếu không có bản ghi nào). Đó là hành vi của các bản MySQL cũ. Trên MySQL 8.4 mình đo được: record lock trên 2, next-key trên 5, và **không** khoá gì trên 9. Bài học: khi cần biết chính xác câu nào khoá gì, chạy thử trên đúng phiên bản bạn dùng và đọc `data_locks`, đừng tin sơ đồ.
:::

**"Vì sao nó khoá cả những dòng thừa?"** Slide trích một đoạn vui của tác giả Nichter khuyên đừng đào sâu vì "InnoDB là hộp đen", và đưa ra câu trả lời ngắn: để giữ REPEATABLE READ. Cụ thể hơn: đọc có khoá ở RR phải bảo đảm chạy lại câu đó trong cùng transaction thì không xuất hiện dòng mới (phantom). Cách InnoDB làm là khoá **khoảng** trên index nó đã quét, không chỉ các dòng khớp. Index càng kém chọn lọc, khoảng càng rộng. Đó cũng là lý do RC khoá ít hơn hẳn: RC không hứa chống phantom cho đọc có khoá.

Khi có chờ đợi thật, view `sys.innodb_lock_waits` cho biết ai chặn ai, kèm luôn câu lệnh `KILL` gợi ý:

```text
waiting_query: INSERT INTO account_balance VALUES (4,40,0,'x')
blocking_pid: 21
blocking_query: DO SLEEP(6)
wait_age: 00:00:01
sql_kill_blocking_connection: KILL 21
```

`blocking_query` là câu **đang chạy** của connection chặn, không phải câu đã lấy lock (ở đây lock được lấy bởi câu `UPDATE` trước đó). Muốn biết câu gây ra lock thì xem `performance_schema.events_statements_history` của thread đó.

## 4. Lock contention: thấp hay cao

Contention là mức độ các request **giành cùng một tài nguyên**. Cùng 1.000 request mỗi giây:

- **Contention thấp**: rải trên 1 triệu tài khoản, hai request chạm cùng một dòng là hiếm.
- **Contention cao**: dồn vào một dòng duy nhất, như bộ đếm ghế còn lại của một chuyến bay đang mở bán.

Contention cao giới hạn throughput theo thời gian giữ lock: nếu mỗi transaction giữ khoá dòng nóng 5 ms thì dòng đó phục vụ tối đa khoảng 200 transaction mỗi giây, thêm máy chủ cũng không tăng. Theo dõi bằng `SHOW GLOBAL STATUS LIKE 'Innodb_row_lock%'` (`Innodb_row_lock_waits`, `Innodb_row_lock_time_avg`) và `sys.innodb_lock_waits`.

Mức contention là thứ quyết định nên chọn pessimistic hay optimistic. [Phần 4](/posts/optimistic-va-pessimistic-locking) đo điều này trên bài đặt vé.

## Bài tập

### Bài 1: Lock nào giải bài chuyển tiền

**Đề (diễn đạt lại):** với bài chuyển tiền ở mục 1, (a) cần loại lock nào theo thao tác, (b) loại row lock nào.

**Lời giải:** (a) exclusive lock, vì request sau phải chờ cả việc đọc-để-quyết-định lẫn việc ghi; `FOR SHARE` không đủ vì hai bên cùng giữ S rồi cùng xin X sẽ deadlock. (b) record lock: điều kiện là khoá chính so sánh bằng, nên `data_locks` chỉ có `X,REC_NOT_GAP` trên đúng tài khoản A (dòng đầu của bảng ở mục 3). Tốt hơn nữa là không cần đọc trước: `UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30` lấy đúng record lock đó trong một câu.

### Bài 2: Dự đoán rồi kiểm chứng lock

**Đề (tự đặt thêm):** trước khi đưa một câu `UPDATE` vào luồng nóng, dự đoán nó khoá gì rồi kiểm chứng.

**Lời giải:** quy trình mình dùng cho bảng ở mục 3: tạo bảng nhỏ có đủ các loại index như production, mở transaction ở đúng isolation level của ứng dụng, chạy câu lệnh, đọc `data_locks`, rollback. Viết lại thành script nhận câu lệnh làm tham số để chạy trong CI khi thay đổi truy vấn nóng:

```bash
run() {  # $1 = isolation level, $2 = câu lệnh
  mysql -t lab <<SQL
SET SESSION TRANSACTION ISOLATION LEVEL $1;
START TRANSACTION;
$2;
SELECT index_name, lock_type, lock_mode, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'account_balance' ORDER BY index_name, lock_data;
ROLLBACK;
SQL
}
run "REPEATABLE READ" "UPDATE account_balance SET balance = balance + 10 WHERE owner_id = 20"
```

Kết quả bất ngờ thường gặp nhất: câu lọc bằng index phụ không unique khoá thêm một gap trên bản ghi kế tiếp, và câu thiếu index khoá cả bảng.

## Câu hỏi phỏng vấn

### Junior

:::interview[Shared lock và exclusive lock khác nhau thế nào?]{level=junior}
Shared (S) là khoá đọc: nhiều transaction giữ cùng lúc được, nhưng chặn người muốn ghi. Exclusive (X) là khoá ghi: chỉ một transaction giữ, chặn cả S lẫn X của người khác. `FOR SHARE` lấy S; `FOR UPDATE`, `UPDATE`, `DELETE` lấy X. `SELECT` thường không lấy lock nào nhờ MVCC.
:::

:::interview[Vì sao `UPDATE` theo khoá chính là kiểu khoá rẻ nhất trong InnoDB?]{level=junior}
So sánh bằng trên khoá chính tìm đúng một bản ghi trong clustered index, nên InnoDB chỉ đặt một record lock (`X,REC_NOT_GAP`) trên bản ghi đó, ở cả REPEATABLE READ lẫn READ COMMITTED. Không có gap lock, không khoá thêm bản ghi trên index phụ, nên không chặn insert hay update của dòng khác.
:::

### Mid

:::interview[Intention lock dùng để làm gì?]{level=mid}
Là lock mức bảng (IS/IX) đặt trước khi khoá dòng, báo "transaction này đang giữ lock S/X ở vài dòng". Nhờ đó một yêu cầu khoá cả bảng chỉ cần kiểm tra intention lock, không phải quét từng dòng. Intention lock không chặn nhau, nên không làm giảm song song ở mức dòng.
:::

:::interview[Câu `UPDATE` trên cột không có index ở REPEATABLE READ khoá những gì?]{level=mid}
Nó phải quét clustered index, và ở RR khoá next-key **mọi bản ghi đã quét** cộng supremum, tức là cả bảng, chặn mọi update và insert khác. Ở READ COMMITTED, InnoDB nhả ngay lock của các dòng không khớp `WHERE`. Cách sửa đúng là thêm index cho điều kiện.
:::

### Senior

:::interview[Đọc `data_locks` thấy `X,GAP` và `X,GAP,INSERT_INTENTION WAITING` trên cùng một bản ghi. Chuyện gì đang xảy ra?]{level=senior}
Một transaction giữ gap (hoặc next-key) lock trên khoảng trước bản ghi đó, thường do đọc có khoá hoặc `UPDATE` theo khoảng ở RR, hoặc `SELECT ... FOR UPDATE` trên một giá trị không tồn tại. Transaction kia muốn `INSERT` vào khoảng đó nên phải chờ insert intention lock. Nếu cả hai cùng giữ gap rồi cùng insert thì thành deadlock. Hướng xử lý: dùng unique constraint thay cho check-then-insert, khoá theo khoá chính, hoặc cân nhắc READ COMMITTED.
:::

:::interview[Một sơ đồ cho thấy câu UPDATE theo khoảng khoá cả bản ghi sau khoảng. Bạn kiểm chứng thế nào?]{level=senior}
Chạy câu đó trong một transaction trên đúng phiên bản MySQL đang dùng, rồi đọc `performance_schema.data_locks` (`index_name`, `lock_mode`, `lock_data`). Trên MySQL 8.4, `BETWEEN 2 AND 5` trên khoá chính chỉ khoá record 2 và next-key 5, không khoá bản ghi kế tiếp; các bản cũ thì có. Hành vi khoá thay đổi giữa các phiên bản, nên luôn đo thay vì tin sơ đồ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| shared lock | /ʃerd lɑːk/ | khoá đọc | "Several transactions can hold a shared lock on the same row." |
| exclusive lock | /ɪkˈskluː.sɪv lɑːk/ | khoá ghi | "SELECT FOR UPDATE takes an exclusive lock until commit." |
| intention lock | /ɪnˈten.ʃən lɑːk/ | khoá ý định mức bảng | "Intention locks let a table lock detect conflicts without scanning rows." |
| record lock | /ˈrek.ɚd lɑːk/ | khoá một bản ghi | "An equality match on the primary key takes a single record lock." |
| gap lock | /ɡæp lɑːk/ | khoá khoảng trống | "The gap lock blocked inserts between 2 and 5." |
| next-key lock | /nekst kiː lɑːk/ | khoá bản ghi + khoảng trước | "Repeatable read uses next-key locks to prevent phantoms." |
| insert intention lock | /ɪnˈsɝːt ɪnˈten.ʃən lɑːk/ | khoá xin chèn vào khoảng | "The insert was waiting on an insert intention lock." |
| lock contention | /lɑːk kənˈten.ʃən/ | tranh chấp khoá | "High lock contention on one row caps throughput no matter how many servers we add." |
| supremum | /sʊˈpriː.məm/ | bản ghi ảo sau bản ghi cuối | "Without an index, the update locked every row and the supremum." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
