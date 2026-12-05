---
title: "Cron job dọn dữ liệu: xoá theo batch, archive và partition"
description: "Vì sao một câu DELETE hàng triệu dòng làm hại database, xoá theo batch mỗi batch một transaction, archive trước khi xoá, DROP PARTITION, quan sát job và một job purge hoàn chỉnh với Spring."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> Cụm bài **Cron job**: [1. Biểu thức cron và @Scheduled](/posts/cron-job) · **2. Xoá dữ liệu cũ an toàn**

Hệ thống **xoá mềm** (soft delete: đổi `status` thành `INACTIVE` thay vì xoá dòng) làm bảng phình mãi, index to ra, query và backup chậm dần. Bài này viết cron job **backup rồi xoá cứng** dòng `INACTIVE` quá X tháng mà không làm hại database production. Lên lịch (biểu thức cron, `@Scheduled`, ShedLock, idempotency) đã có ở [phần 1](/posts/cron-job).

:::summary
```mermaid
flowchart TD
  S["Job bắt đầu, giành lock"] --> Q["Lấy tối đa N id thoả điều kiện"]
  Q --> E{"Còn dòng nào?"}
  E -- "không" --> D["Ghi log, metric, nhả lock"]
  E -- "có" --> T["Một transaction: archive + xoá"]
  T --> P["Nghỉ ngắn"] --> Q
```

- Không xoá hàng triệu dòng bằng một câu `DELETE`: transaction dài, lock lâu, WAL/binlog dồn, **replica trễ**.
- **Xoá theo batch** 500–5000 dòng, mỗi batch một transaction ngắn, nghỉ ngắn giữa các batch.
- **Archive và xoá trong cùng transaction**: không dòng nào bị xoá mà chưa backup.
- Bảng partition theo thời gian thì `DROP PARTITION` gần như tức thì.
- Job **không chạy** thì không có log lỗi: cần **dead man's switch**, alert khi quá 25 giờ chưa thành công.

**Đọc tiếp nếu:** bạn sắp viết job dọn dữ liệu cũ.
:::

::::sheet
### Vì sao không xoá một phát
Một câu `DELETE` hàng triệu dòng là một **transaction rất dài**, và cả database trả giá cho nó.

- Lock các dòng lâu, chặn giao dịch khác
- WAL/binlog dồn, **replica bị trễ**, có thể đầy đĩa
- PostgreSQL để lại dead tuple; InnoDB phình undo log
- Lỗi giữa chừng là rollback toàn bộ

### Vòng lặp xoá theo batch
Lặp "lấy N id, archive, xoá, commit, nghỉ" tới khi hết dòng. Mỗi **batch** 500–5000 dòng, một transaction ngắn dưới vài giây.

```mermaid
flowchart TD
  Q["Lấy tối đa N id"] --> E{"Còn dòng?"}
  E -->|"không"| D["Log, metric, nhả lock"]
  E -->|"có"| A["Copy sang archive"]
  A --> X["Xoá N dòng"]
  X --> C["Commit batch"]
  C --> P["Nghỉ ngắn"]
  P --> Q
```

### Archive và xoá cùng transaction
Xoá cứng không đảo ngược được. Bảng archive cùng DB là cách duy nhất **atomic** với lệnh xoá: không dòng nào mất mà chưa backup.

```sql
WITH batch AS (SELECT id FROM products
  WHERE status = 'INACTIVE' AND updated_at < :cutoff
  ORDER BY id LIMIT :n FOR UPDATE SKIP LOCKED),
archived AS (INSERT INTO products_archive
  SELECT p.*, now() FROM products p
  JOIN batch b ON b.id = p.id RETURNING id)
DELETE FROM products p USING archived a
WHERE p.id = a.id;
```

### Index, foreign key và giới hạn
Batch chỉ nhanh khi có **index** cho điều kiện lọc; xoá theo điều kiện nên dừng ở đâu, chạy lại cũng đúng.

| Điểm | Cách làm |
| --- | --- |
| Index | `(status, updated_at)` hoặc partial index |
| Foreign key | Xoá bảng con trước; cẩn thận `CASCADE` |
| Thời gian | Giờ thấp điểm, dừng sau X phút |

### Partition hay xoá theo batch
Bảng partition theo thời gian thì dọn dữ liệu là **`DROP PARTITION`**: một tháng 65.000 dòng mất 2 ms, so với `DELETE` 316 ms kèm WAL.

| Cách | Hợp khi |
| --- | --- |
| Xoá theo batch | Mọi bảng, dữ liệu nghiệp vụ |
| `DROP PARTITION` | Log, event, lịch sử |

### Ghi nhớ
- Batch nhỏ, transaction ngắn, nghỉ giữa các batch.
- Archive và xoá trong cùng transaction.
- Không có index thì mỗi batch là một full scan.
- Alert theo lần thành công gần nhất, ví dụ 25 giờ.
### Điểm phỏng vấn
- Xoá 50 triệu dòng production thế nào? → Batch có index, archive cùng transaction, giới hạn giờ.
- `SKIP LOCKED` giúp gì? → Bỏ qua dòng đang khoá, không chờ, không tranh.
- Biết cron âm thầm ngừng chạy? → Dead man's switch theo `job_last_success_timestamp`.
### Lỗi thường gặp
- Chỉ log lỗi: job không chạy thì không có log nào.
- Job "mỗi năm một lần": lỡ một lần chờ 12 tháng.
- Archive dữ liệu cá nhân mà người dùng đã yêu cầu xoá hẳn.
::::

## 1. Vấn đề

Job đêm chạy `DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months'` trên bảng 40 triệu dòng. Câu lệnh chạy 50 phút, **replica trễ 35 phút**, khách đọc đơn cũ trên trang lịch sử; tới phút 50 thì lỗi hết đĩa WAL và rollback toàn bộ.

## 2. Ý chính

Dọn kho bằng từng xe nhỏ, mỗi chuyến ghi sổ xong mới đi chuyến sau, thay vì chặn cổng kho cả ngày cho một chuyến khổng lồ.

| Một câu `DELETE` lớn | Hậu quả |
| --- | --- |
| Transaction rất dài | lock các dòng, chặn giao dịch khác |
| WAL/binlog dồn | replica trễ, có thể đầy đĩa |
| Rác phiên bản | PostgreSQL để lại hàng triệu dead tuple; InnoDB phình undo log |

### 2.1 Batch hay partition, archive ở đâu?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Xoá theo batch | mọi bảng, dữ liệu nghiệp vụ | bảng log khổng lồ đã partition |
| `DETACH`/`DROP PARTITION` | log, event, lịch sử partition theo thời gian | `INACTIVE` không gắn với thời điểm tạo |
| Bảng archive cùng DB | cần atomic với lệnh xoá, khôi phục bằng SQL | dung lượng DB chính đã căng |

Trên PostgreSQL, bỏ dữ liệu một tháng (~65.000 dòng): `DELETE` 316 ms, sinh WAL và dead tuple; `DETACH PARTITION` 2 ms.

### 2.2 Những gì phải có

- **Index** cho điều kiện lọc: `(status, updated_at)` hoặc partial index `WHERE status = 'INACTIVE'`; thiếu là mỗi batch full scan.
- **Foreign key**: xoá bảng con trước; cẩn thận `ON DELETE CASCADE` kéo hàng chục nghìn dòng con vào một transaction.
- **Giới hạn thời gian**: dừng sau X phút, lần sau làm tiếp; xoá theo điều kiện nên tiếp ở đâu cũng đúng.

## 3. Trong Java

PostgreSQL archive và xoá trong **một câu** bằng data-modifying CTE; Java lặp tới khi hết.

```java
String sql = """
    WITH batch AS (
        SELECT id FROM products
        WHERE status = 'INACTIVE' AND updated_at < ?
        ORDER BY id LIMIT ? FOR UPDATE SKIP LOCKED),
    moved AS (
        INSERT INTO products_archive SELECT p.* FROM products p JOIN batch b ON b.id = p.id)
    DELETE FROM products p USING batch b WHERE p.id = b.id""";

Instant deadline = clock.instant().plus(props.maxDuration());
int deleted;
do {
    deleted = tx.execute(s -> jdbc.update(sql, cutoff, props.batchSize()));  // một batch, một transaction
    total += deleted;
    Thread.sleep(100);                                                        // cho replica thở
} while (deleted > 0 && clock.instant().isBefore(deadline));
log.info("purged {} rows from products", total);
```

MySQL: `DELETE ... ORDER BY id LIMIT 1000` chạy trực tiếp.

::::deep[Cách tìm transaction quá lớn đang chạy]
- MySQL: `information_schema.innodb_trx` có `trx_rows_modified`, `trx_rows_locked`.
- PostgreSQL: `pg_stat_activity` cho tuổi transaction; `pg_stat_user_tables.n_dead_tup` cho số dead tuple chờ `VACUUM`.
- Độ trễ replica: `pg_stat_replication.replay_lag` hoặc `SHOW REPLICA STATUS` (`Seconds_Behind_Source`). Job nên đọc số này và giãn thời gian nghỉ khi trễ tăng.
::::

## 4. Làm việc với AI

**Giao cho AI:** vòng lặp batch, migration thêm index và bảng archive, test với dữ liệu lớn.

**Tự kiểm trong code AI viết:**

- [ ] Không có một câu `DELETE` cho toàn bộ dữ liệu cũ.
- [ ] Archive và xoá cùng transaction (hoặc xác nhận file và số dòng trước khi xoá).
- [ ] Có index khớp điều kiện lọc.
- [ ] Có giới hạn tổng thời gian chạy và metric lần thành công gần nhất.

## 5. Bài tập

### Bài 1: Job ngày 1 tháng 6

Đề: viết job chạy **00:00:00 ngày 1 tháng 6 hàng năm** để xoá các bản ghi `INACTIVE` trong các bảng của hệ thống. Viết biểu thức cron, cấu hình, và nói bạn sẽ đề xuất gì với người đưa yêu cầu.

::::deep[Lời giải Bài 1]
Cron Spring: `0 0 0 1 6 *` với `zone = "Asia/Ho_Chi_Minh"`; các lần chạy kế tiếp là 01/06/2026, 01/06/2027...

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M
    batch-size: 1000
    max-duration: PT2H
```

- `@SchedulerLock(lockAtMostFor = "PT3H")` dài hơn `max-duration` để lock không hết hạn khi job còn chạy.
- Danh sách bảng theo thứ tự con trước cha; mỗi bảng chạy vòng lặp ở mục 3.
- **Đề xuất**: `@Scheduled` không chạy bù, nên nếu đêm 31/5 app đang deploy thì phải chờ 12 tháng. Chạy **hàng đêm** (`0 0 2 * * *`) với cùng điều kiện "INACTIVE quá 6 tháng": mỗi lần xoá ít, tải đều, lỡ một đêm thì đêm sau bù. Nếu nghiệp vụ thật sự cần ngày 1/6, hỏi vì sao (quy định gì?).
::::

### Bài 2: Job im lặng

Dashboard dung lượng DB tăng đều 3 tháng nay; không ai thấy lỗi của job dọn dẹp trong log. Hoá ra job đã không chạy từ lần đổi cấu hình cron. Vì sao không ai biết, và bạn thêm gì?

::::deep[Lời giải Bài 2]
Alert theo lỗi không bao giờ kêu khi job **không chạy**: không có lần chạy thì không có lỗi để log. Thêm **dead man's switch**: job ghi `job_last_success_timestamp` khi xong; alert khi `now() - job_last_success_timestamp > 25h`. Thêm metric `rows_deleted_total` để thấy job chạy nhưng không xoá gì (điều kiện sai, index sai).
::::

## Tóm tắt

- Không xoá hàng triệu dòng bằng một câu `DELETE`.
- Xoá theo batch, mỗi batch một transaction ngắn, có index.
- Archive và xoá trong cùng transaction.
- Bảng partition theo thời gian thì `DROP PARTITION`.
- Alert theo lần thành công gần nhất; ưu tiên job hàng đêm theo điều kiện dữ liệu.

Đọc thêm: [Biểu thức cron và @Scheduled](/posts/cron-job).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| soft delete / hard delete | /sɒft dɪˈliːt/ | xoá mềm / xoá cứng | "We soft delete first and hard delete after six months." |
| purge | /pɜːrdʒ/ | dọn sạch, xoá hẳn | "A nightly job purges inactive rows older than six months." |
| archive | /ˈɑːrkaɪv/ | lưu trữ | "Rows are archived in the same transaction before they're deleted." |
| batch | /bætʃ/ | lô | "Deleting in small batches keeps transactions short." |
| replication lag | /ˌrɛplɪˈkeɪʃən læɡ/ | độ trễ bản sao | "A huge delete can cause replication lag on read replicas." |
| retention | /rɪˈtɛnʃən/ | thời hạn lưu giữ | "Our retention policy keeps archived data for two years." |
| off-peak hours | /ɒf piːk/ | giờ thấp điểm | "Heavy cleanup runs during off-peak hours." |
| dead man's switch | /dɛd mænz swɪtʃ/ | cảnh báo khi không có tín hiệu | "We alert if the job hasn't reported success in 25 hours." |
| time budget | /taɪm ˈbʌdʒɪt/ | giới hạn thời gian chạy | "The job stops when its time budget runs out and resumes next time." |
