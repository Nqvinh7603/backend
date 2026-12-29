---
title: "Lock trong InnoDB: xem từng câu lệnh khoá gì bằng data_locks"
description: "Tài khoản có 50, hai lệnh chuyển 30 và 40 cùng qua, số dư thành -20 dù code nằm trong transaction. Sửa cho đúng, rồi dùng data_locks trên MySQL 8.4 để thấy tận mắt mỗi câu lệnh khoá những gì."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [innodb-locks, data-locks, gap-lock, intention-lock, lock-contention]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · **3. Lock trong InnoDB** · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

:::summary
Đọc số dư bằng `SELECT` thường rồi mới quyết định ghi thì hai request vẫn chen được vào nhau, có transaction hay không cũng vậy. Đưa điều kiện vào chính câu `UPDATE`, hoặc đọc bằng `FOR UPDATE`. Ở mức mặc định của MySQL, một câu ghi khoá mọi chỗ nó đã quét qua, nên cột trong `WHERE` thiếu index là khoá cả bảng.
:::

::::sheet
### Race check-then-act làm số dư âm
Hai request cùng đọc số dư 50 rồi cùng trừ, nên số dư thành -20. Lỗi này gọi là **check-then-act**. Transaction REPEATABLE READ (RR) không chặn được vì `SELECT` thường không khoá dòng.

```mermaid
sequenceDiagram
  participant R1 as A→B 30
  participant DB as account A
  participant R2 as A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  R1->>DB: UPDATE amount - 30 (20)
  R2->>DB: UPDATE amount - 40 (-20)
```

### UPDATE có điều kiện, FOR UPDATE và cột version
Cách rẻ nhất là đưa điều kiện vào câu `UPDATE`. Nếu phải đọc trước khi ghi, dùng `FOR UPDATE` để request sau phải chờ.

```sql
-- 1. Gộp điều kiện vào câu ghi
UPDATE account SET amount = amount - 30
WHERE id = 'A' AND amount >= 30;
-- 2. Pessimistic: khoá dòng khi đọc
SELECT amount FROM account
WHERE id = 'A' FOR UPDATE;
-- 3. Optimistic: kiểm version khi ghi
UPDATE account SET amount = 20, version = 8
WHERE id = 'A' AND version = 7;
```

### Các loại row lock trong InnoDB
Nhiều transaction cùng giữ được khoá shared (S), còn khoá exclusive (X) thì chỉ một. Có loại khoá cả khoảng trống (**gap**) giữa các bản ghi.

| Lock | Tên trong `data_locks` | Khoá gì |
| --- | --- | --- |
| Record | `X,REC_NOT_GAP` | Đúng một bản ghi index |
| Gap | `X,GAP` | Khoảng trước bản ghi, chặn insert |
| Next-key | `X` | Bản ghi + khoảng trước nó |
| Insert intention | `X,GAP,INSERT_INTENTION` | Chờ chèn vào gap đang bị khoá |

### Khoá của câu UPDATE theo index và isolation level
Để xem khoá, chạy câu lệnh trong transaction chưa commit rồi đọc **`performance_schema.data_locks`** từ session khác. Ở RR, InnoDB khoá cả khoảng index đã quét để chống phantom.

- PK so sánh bằng: một record lock, ở cả RR và READ COMMITTED (RC)
- Khoảng trên PK, RR: có next-key lock, chặn insert vào khoảng đó
- Index phụ, RR: khoá cả index phụ, PK và gap
- Cột không index: RR khoá mọi dòng, RC chỉ giữ khoá dòng khớp

### Lock contention trên hot row
**Lock contention** là tình trạng nhiều request cùng chờ một khoá. Mỗi lần khoá một dòng 5 ms thì chỉ chạy được tối đa 200 transaction mỗi giây, dù thêm server.

| Kịch bản | Contention |
| --- | --- |
| 1.000 req/s rải trên 1 triệu tài khoản | Thấp, hiếm khi chờ |
| 1.000 req/s vào bộ đếm ghế một chuyến | Cao, xếp hàng chờ lock |

### Ghi nhớ
- `SELECT` thường đọc qua MVCC, không bị khoá X chặn.
- Intention lock (IS/IX) báo rằng transaction sẽ khoá dòng trong bảng.
- READ COMMITTED khoá ít hơn hẳn REPEATABLE READ.
- Theo dõi `Innodb_row_lock_waits` và `Innodb_row_lock_time_avg`.
### Điểm phỏng vấn
- Chuyển tiền dùng lock gì? → Exclusive record lock, lấy bằng `FOR UPDATE` theo primary key.
- Vì sao `FOR SHARE` gây deadlock? → Hai bên cùng giữ S rồi cùng xin X.
- Gap lock để làm gì? → Chống phantom ở REPEATABLE READ.
### Lỗi thường gặp
- Chạy `UPDATE` theo cột không có index ở RR, làm khoá cả bảng.
- Tin rằng transaction RR tự chống được check-then-act.
- Đoán lock mà không đọc `data_locks` trên đúng phiên bản đang dùng.
::::

Tài khoản A có 50. Hai lệnh chuyển tiền tới gần như cùng lúc, một lệnh 30, một lệnh 40. Code đọc số dư, thấy đủ thì trừ. Cả hai lệnh đều thành công, và A còn -20.

```mermaid
sequenceDiagram
  participant R1 as Request A→B 30
  participant DB as account A (50)
  participant R2 as Request A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  R1->>DB: UPDATE amount - 30 (20)
  R2->>DB: UPDATE amount - 40 (-20)
```

Code đó nằm trong `@Transactional`, database chạy ở REPEATABLE READ, mức mặc định của MySQL. Người viết tin là vậy đã an toàn. Nhưng `SELECT` thường không khoá gì cả, nó chỉ đọc một bản chụp. Lúc request thứ hai trừ tiền, con số 50 mà nó đọc được đã cũ.

## UPDATE có điều kiện và FOR UPDATE chống số dư âm

Cách rẻ nhất là bỏ hẳn bước đọc:

```sql
-- Gộp kiểm tra vào câu ghi: một câu, nguyên tử, một record lock
UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30;
-- affected rows = 0: không đủ tiền

-- Hoặc khoá khi đọc
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR UPDATE;   -- request kia chờ ở đây
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;
```

Hai request cùng chạy câu đầu thì một bên phải chờ. Tới lượt mình, nó so `amount >= 30` với số mới nhất, không đủ thì không sửa dòng nào. Việc của bạn là kiểm số dòng bị ảnh hưởng. Quên bước đó thì khách được báo chuyển thành công trong khi tiền còn nguyên.

Khi phải xem thêm dữ liệu khác mới quyết được, như hạn mức trong ngày hay trạng thái tài khoản, dùng cách thứ hai. `FOR UPDATE` lấy khoá ghi ngay từ lúc đọc, request sau đứng chờ ở đó. Khoá giữ tới lúc commit, nên đừng gọi HTTP ở giữa.

Cách nữa là thêm cột `version` rồi kiểm lúc ghi. Nó hợp khi ít người đụng cùng một dòng, [phần 4](https://steelreed.com/posts/optimistic-va-pessimistic-locking/) so sánh kỹ.

## Bảng data_locks cho biết câu lệnh khoá gì

Nhiều người đoán câu lệnh khoá gì, trong khi MySQL cho bạn xem trực tiếp. Mở transaction, chạy câu lệnh, chưa commit, rồi sang một session khác:

```sql
-- Xem đúng câu đang khoá gì (chạy ở session khác khi transaction còn mở)
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks WHERE object_name = 'account';
-- PRIMARY | RECORD | X,REC_NOT_GAP | GRANTED | 'A'
```

`X` là khoá ghi, `REC_NOT_GAP` nghĩa là khoá đúng dòng đó và không gì thêm. Đây là trường hợp khoá ít nhất: tìm bằng khoá chính, một dòng, ai làm việc với tài khoản khác không bị ảnh hưởng.

Đổi điều kiện đi thì kết quả đổi khá nhiều. Bảng dưới đo trên MySQL 8.4, với một bảng bốn dòng có khoá 1, 2, 5, 9. Cột `owner_id` có index, cột `note` thì không.

| Câu lệnh | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `WHERE id = 2` | `X,REC_NOT_GAP` trên 2 | như RR |
| `WHERE id BETWEEN 2 AND 5` | record trên 2, next-key trên 5 | record trên 2 và 5 |
| `WHERE owner_id = 20` (index phụ) | next-key trên index phụ + gap tới dòng kế, record trên PK | chỉ record |
| `WHERE note = 'c'` (không index) | `X` trên **cả 4 dòng** + supremum | chỉ dòng khớp |
| `WHERE id = 4 FOR UPDATE` (không tồn tại) | `X,GAP` trên 5 | không khoá |

Nhiều sơ đồ trên mạng vẽ dòng thứ hai khoá luôn cả số 9. Các bản MySQL cũ làm vậy, 8.4 thì không. Gặp lúc nghi ngờ, chạy thử trên đúng bản bạn đang dùng.

## Gap lock và next-key lock ở mức REPEATABLE READ

Ở dòng cuối của bảng trên, câu lệnh tìm số 4, không thấy, nhưng vẫn khoá. Nó khoá khoảng trống trước số 5, gọi là gap lock. Trong lúc đó không ai chèn được số 3 hay số 4.

MySQL làm vậy để bảo đảm REPEATABLE READ cho các câu đọc có khoá: chạy lại câu đó trong cùng transaction thì không có dòng mới nào chen vào. Next-key là khoá một dòng cùng khoảng trống ngay trước nó. PostgreSQL không có loại khoá này.

Hệ quả thực tế nằm ở dòng `note`. Không có index, câu lệnh phải quét hết bảng, và quét qua dòng nào thì khoá dòng đó. Một job sửa ba dòng có thể chặn cả hệ thống. Vì vậy cột trong `WHERE` của mọi câu `UPDATE` và `DELETE` chạy thường xuyên phải có index. Chuyển job sang READ COMMITTED cũng giảm nhiều khoá, vì những dòng không khớp được nhả ra ngay.

## Lock contention trên một dòng nóng (hot row)

Khoá đúng rồi vẫn có thể chậm. Bộ đếm ghế của một chuyến bay đông người đặt là một dòng, và mỗi lúc chỉ một transaction giữ được nó. Mỗi lần giữ 5 ms thì cao nhất là 200 transaction mỗi giây, thêm server cũng vẫn vậy.

Việc đầu tiên là rút ngắn thời gian giữ: để câu `UPDATE` vào dòng nóng ở cuối transaction, sát lúc commit. Vẫn chưa đủ thì tách ra nhiều dòng, ví dụ chia số ghế thành mười phần. Muốn biết ai đang chờ ai, xem `sys.innodb_lock_waits`.

## Bài tập

### Bài 1: Tìm lỗi khi chuyển tiền bằng SELECT FOR SHARE

AI viết đoạn này và ghi "có khoá nên không âm". Số dư đúng là không âm thật, nhưng có chuyện khác. Tìm nó, viết test cho thấy, rồi sửa.

```sql
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR SHARE;
-- app: if (amount >= 30)
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;
```

::::deep[Lời giải Bài 1]
`FOR SHARE` là khoá đọc, hai request giữ cùng lúc được. Cả hai thấy đủ tiền, rồi cả hai xin khoá ghi. Bên này chờ bên kia nhả khoá đọc, bên kia cũng vậy. InnoDB nhận ra deadlock và huỷ một bên với lỗi 1213, khách của bên đó thấy lỗi dù tài khoản có thể vẫn đủ tiền.

Test: hai thread cùng xuất phát bằng `CountDownLatch`, chạy trên MySQL thật qua Testcontainers, đếm số lỗi 1213. Thường mỗi cặp ra một lỗi.

Sửa bằng `UPDATE ... WHERE id = 'A' AND amount >= 30` rồi kiểm số dòng, hoặc đổi `FOR SHARE` thành `FOR UPDATE`.
::::

### Bài 2: Job UPDATE làm API báo Lock wait timeout exceeded

Job mới chạy `UPDATE account SET status = 'FROZEN' WHERE note LIKE '%fraud%'` ở REPEATABLE READ, hết 40 giây. Trong lúc đó API chuyển tiền trả `Lock wait timeout exceeded` hàng loạt. Vì sao, 15 phút đầu bạn làm gì, và viết lại job thế nào? Thêm index cho `note` có giúp được không?

::::deep[Lời giải Bài 2]
Câu lệnh quét cả bảng và giữ khoá trên mọi dòng đã đi qua cho tới khi commit. Càng về cuối, càng nhiều tài khoản bị chặn. Index thường cho `note` không giúp gì, vì `LIKE '%fraud%'` có dấu `%` ở đầu nên vẫn phải quét hết.

Trước mắt dừng job. MySQL rollback phần đã sửa rồi nhả khoá, các lệnh chuyển tiền gửi lại sẽ qua.

Viết lại: tìm id bằng `SELECT` thường, câu này không khoá gì. Rồi `UPDATE ... WHERE id IN (...)` từng lô nhỏ, mỗi lô một transaction. Trước khi deploy, chạy một lô và xem `data_locks` để chắc là chỉ các id đó bị khoá.
::::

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
