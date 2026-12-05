---
title: "Lock trong InnoDB: từ global lock tới gap lock, đọc bằng data_locks"
description: "Bài toán chuyển tiền bị âm số dư, các loại lock của MySQL từ global tới row (intention, AUTO-INC, record, gap, next-key, insert intention), và performance_schema.data_locks cho từng kiểu câu lệnh ở REPEATABLE READ và READ COMMITTED, đo trên MySQL 8.4."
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

- Đọc, kiểm tra rồi ghi là race **check-then-act**; bọc trong transaction RR vẫn sai vì `SELECT` thường không khoá.
- Rẻ nhất: gộp điều kiện vào câu ghi (`... WHERE amount >= 30`); cần đọc trước thì `FOR UPDATE`, không `FOR SHARE`.
- `UPDATE` theo primary key so sánh bằng chỉ lấy một **record lock** (`X,REC_NOT_GAP`) ở cả RR lẫn RC.
- Ở RR, InnoDB khoá **khoảng** index đã quét (gap, next-key) để chống phantom; cột không index thì khoá cả bảng.
- Đừng đoán: đọc `performance_schema.data_locks` trên đúng phiên bản bạn dùng.

**Đọc tiếp nếu:** bạn sắp đưa một câu `UPDATE` vào luồng nóng, hoặc gặp `Lock wait timeout exceeded` mà không hiểu vì sao.
:::

::::sheet
### Chuyển tiền làm số dư âm
Hai request cùng đọc số dư 50, cùng thấy đủ tiền, cùng trừ: số dư thành -20. Đây là race **check-then-act**; bọc trong transaction RR vẫn sai vì `SELECT` thường **không khoá**.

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

### Ba cách sửa
Từ rẻ tới đắt. Khi đọc để quyết định ghi, dùng **`FOR UPDATE`** (khoá X ngay từ đầu, người sau chờ), không phải `FOR SHARE`.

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

### Các loại row lock
**Shared (S)** cho nhiều người cùng đọc có khoá; **Exclusive (X)** chỉ cho một người. Bốn loại row lock khác nhau ở chỗ có khoá **khoảng trống** giữa các bản ghi không.

| Lock | Tên trong `data_locks` | Khoá gì |
| --- | --- | --- |
| Record | `X,REC_NOT_GAP` | Đúng một bản ghi index |
| Gap | `X,GAP` | Khoảng trước bản ghi, chặn insert |
| Next-key | `X` | Bản ghi + khoảng trước nó |
| Insert intention | `X,GAP,INSERT_INTENTION` | Xin chèn, chờ gap của người khác |

### Một câu UPDATE khoá gì
Đừng đoán: mở transaction, chạy câu lệnh, đọc **`performance_schema.data_locks`**, rollback. Ở **RR**, InnoDB khoá khoảng index đã quét để chống phantom.

- PK so sánh bằng: một record lock, cả RR lẫn RC
- Khoảng trên PK, RR: next-key, chặn insert vào khoảng
- Index phụ, RR: khoá cả index phụ, PK và gap
- Cột không index, RR: khoá cả bảng; RC chỉ dòng khớp

### Dòng nóng
**Contention** là mức các request giành cùng một tài nguyên. Giữ khoá một dòng nóng 5 ms thì tối đa ~**200 transaction/giây**, thêm máy chủ không giúp.

| Kịch bản | Contention |
| --- | --- |
| 1.000 req/s rải trên 1 triệu tài khoản | Thấp, hiếm khi chờ |
| 1.000 req/s vào bộ đếm ghế một chuyến | Cao, xếp hàng chờ lock |

### Ghi nhớ
- `SELECT` thường đọc qua MVCC, không bị khoá X chặn.
- Intention lock (IS/IX) báo bảng có dòng sắp bị khoá.
- RC khoá ít hơn hẳn RR.
- Theo dõi `Innodb_row_lock_waits`, `Innodb_row_lock_time_avg`.
### Điểm phỏng vấn
- Chuyển tiền dùng lock gì? → Exclusive record lock, `FOR UPDATE` theo primary key.
- Vì sao `FOR SHARE` deadlock? → Hai bên cùng giữ S, cùng xin X.
- Gap lock để làm gì? → Chống phantom ở REPEATABLE READ.
### Lỗi thường gặp
- `UPDATE` trên cột không index ở RR, khoá cả bảng.
- Tin transaction RR tự chống check-then-act.
- Đoán lock thay vì đọc `data_locks` trên đúng phiên bản.
::::

## 1. Vấn đề

Tài khoản A có 50. Hai request chuyển 30 và 40 chạy cùng lúc, cả hai đọc thấy 50, cả hai cho qua: số dư thành **-20**. Code nằm trong `@Transactional` ở REPEATABLE READ, nên ai cũng tưởng nó an toàn.

## 2. Ý chính

Đây là **check-then-act**: quyết định dựa trên số đã cũ. Ở RR, `SELECT` thường đọc snapshot (MVCC), không khoá gì.

| Lock | Tên trong `data_locks` | Khoá khoảng trống? | Ý nghĩa |
| --- | --- | --- | --- |
| Record lock | `X,REC_NOT_GAP` | không | đúng một bản ghi index |
| Gap lock | `X,GAP` | có | khoảng **trước** một bản ghi, chặn insert |
| Next-key lock | `X` | có | bản ghi + khoảng trước nó |
| Insert intention | `X,GAP,INSERT_INTENTION` | đợi gap | xin chèn, bị gap của người khác chặn |

**Shared** (`FOR SHARE`) nhiều transaction cùng giữ; **exclusive** (`FOR UPDATE`, `UPDATE`, `DELETE`) chỉ một. X chỉ chặn đọc có khoá; `SELECT` thường vẫn đọc được.

### 2.1 Mỗi câu khoá gì?

Đo trên MySQL 8.4, bảng 4 dòng khoá 1, 2, 5, 9; `owner_id` có index, `note` không.

| Câu lệnh | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `WHERE id = 2` | `X,REC_NOT_GAP` trên 2 | như RR |
| `WHERE id BETWEEN 2 AND 5` | record trên 2, next-key trên 5 | record trên 2 và 5 |
| `WHERE owner_id = 20` (index phụ) | next-key trên index phụ + gap tới dòng kế, record trên PK | chỉ record |
| `WHERE note = 'c'` (không index) | `X` trên **cả 4 dòng** + supremum | chỉ dòng khớp |
| `WHERE id = 4 FOR UPDATE` (không tồn tại) | `X,GAP` trên 5 | không khoá |

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Điều kiện trong `UPDATE` | quy tắc gói được trong `WHERE` | cần đọc dữ liệu khác để quyết |
| `FOR UPDATE` | đọc để quyết định ghi | chỉ đọc hiển thị |
| Optimistic (`version`) | ít contention | dòng nóng: retry liên tục |

## 3. Trong SQL

Sửa bài chuyển tiền và kiểm chứng lock.

```sql
-- Gộp kiểm tra vào câu ghi: một câu, nguyên tử, một record lock
UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30;
-- affected rows = 0: không đủ tiền

-- Hoặc khoá khi đọc
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR UPDATE;   -- request kia chờ ở đây
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;

-- Xem đúng câu đang khoá gì (chạy ở session khác khi transaction còn mở)
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks WHERE object_name = 'account';
-- PRIMARY | RECORD | X,REC_NOT_GAP | GRANTED | 'A'
```

PostgreSQL không có gap lock: chống phantom bằng SERIALIZABLE (SSI) hoặc unique constraint.

::::deep[Dòng nóng, intention lock và sơ đồ cũ]
- Giữ khoá dòng nóng 5 ms thì dòng đó phục vụ tối đa **~200 transaction/giây**; thêm máy chủ không giúp. Theo dõi `Innodb_row_lock_waits`, `Innodb_row_lock_time_avg` và `sys.innodb_lock_waits`.
- **Intention lock** (IS, IX) tự đặt trên bảng, như biển "phòng có người" ở cửa toà nhà: `LOCK TABLES ... WRITE` nhìn biển, không gõ từng phòng. Mọi dòng `data_locks` đều có kèm một `TABLE ... IX`.
- Nhiều tài liệu vẽ `BETWEEN 2 AND 5` ở RR lock thêm next-key trên **bản ghi kế tiếp** (9). Đó là hành vi của bản MySQL cũ; trên 8.4 không khoá 9. Chạy thử trên đúng phiên bản thay vì tin sơ đồ.
- RR khoá khoảng đã quét: index càng kém chọn lọc, khoảng càng rộng. RC nhả ngay các dòng không khớp `WHERE`.
::::

## 4. Làm việc với AI

**Giao cho AI:** script mở transaction, chạy câu lệnh, in `data_locks`, rollback, cho mỗi truy vấn nóng; chạy trong CI khi truy vấn đổi.

**Tự kiểm trong code AI viết:**

- [ ] Không có "SELECT rồi if rồi UPDATE" mà không khoá; điều kiện nằm trong `UPDATE` hoặc có `FOR UPDATE`.
- [ ] Không dùng `FOR SHARE` cho đọc-để-ghi cùng dòng.
- [ ] Cột trong `WHERE` của `UPDATE`, `DELETE` nóng có index.
- [ ] Kiểm `affected rows`, không bỏ qua giá trị trả về.
- [ ] Transaction ngắn: không gọi HTTP khi đang giữ khoá.

## 5. Bài tập

### Bài 1: Duyệt "đã khoá cho chắc"

AI viết, mô tả "có khoá nên không âm". Tìm lỗi, nêu test chứng minh, sửa.

```sql
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR SHARE;
-- app: if (amount >= 30)
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;
```

::::deep[Lời giải Bài 1]
Hai request cùng lấy S trên A (S tương thích S), cùng thấy đủ tiền, rồi cùng xin X để `UPDATE`: mỗi bên chờ bên kia nhả S. InnoDB phát hiện **deadlock** và rollback một bên (lỗi 1213).

Test: hai thread qua `CountDownLatch` trên MySQL thật (Testcontainers), đếm lỗi 1213: thường ra 1 trên mỗi cặp.

Sửa: bỏ `SELECT`, dùng `UPDATE ... WHERE id = 'A' AND amount >= 30` và kiểm `affected rows`; hoặc đổi sang `FOR UPDATE`.
::::

### Bài 2: Đọc sự cố lock wait

Sau khi deploy job "khoá tài khoản nghi ngờ" chạy `UPDATE account SET status = 'FROZEN' WHERE note LIKE '%fraud%'` ở RR, API chuyển tiền trả `Lock wait timeout exceeded` hàng loạt trong 40 giây job chạy. `note` không có index. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** cột không index nên `UPDATE` quét cả bảng, và ở RR nó giữ next-key lock trên **mọi dòng đã quét** tới khi commit: cả bảng bị khoá 40 giây.
- **15 phút:** dừng job; giao dịch chờ sẽ chạy lại.
- **Sửa gốc:** tìm id cần khoá trước bằng `SELECT` thường (không khoá), rồi `UPDATE ... WHERE id IN (...)` theo lô nhỏ, mỗi lô một transaction ngắn; hoặc chạy job ở READ COMMITTED. Kiểm bằng `data_locks` trước khi deploy.
::::

## Tóm tắt

- Check-then-act trong transaction RR vẫn sai; gộp điều kiện vào `UPDATE`.
- Đọc để ghi: `FOR UPDATE`, không `FOR SHARE`.
- Primary key so sánh bằng: một record lock.
- RR khoá khoảng đã quét; cột không index khoá cả bảng.
- Dự đoán rồi kiểm chứng bằng `data_locks` trên đúng phiên bản.

Đọc thêm: [Phần 4: Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking).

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
