---
title: "Cron job dọn dữ liệu: xoá theo batch, archive và partition"
description: "Một câu DELETE chạy 50 phút làm replica trễ 35 phút rồi hỏng hết, chưa xoá được dòng nào. Cách dọn hàng triệu dòng cũ từng lô nhỏ, chép sang bảng lưu trong cùng một câu lệnh, và biết ngay khi cái job này lặng lẽ ngừng chạy."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> Cụm bài **Cron job**: [1. Biểu thức cron và @Scheduled](/posts/cron-job) · **2. Xoá dữ liệu cũ an toàn**

:::summary
Đừng xoá hàng triệu dòng bằng một câu `DELETE`. Chia thành từng lô khoảng một nghìn dòng, mỗi lô là một transaction ngắn, chép sang bảng lưu và xoá trong cùng transaction đó. Bảng đã chia partition theo tháng thì gỡ cả partition, gần như tức thì. Và nhớ đặt cảnh báo cho trường hợp job không chạy, vì lúc đó không có dòng lỗi nào để bạn thấy.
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

Bảng `orders` có 40 triệu dòng. Hệ thống xoá mềm, tức là đổi `status` thành `INACTIVE` chứ không xoá thật, nên bảng cứ thế phình ra. Một tối, team bật job dọn dẹp chỉ có một câu lệnh: xoá mọi dòng `INACTIVE` quá 6 tháng.

Câu lệnh chạy 50 phút. Trong lúc đó replica trễ 35 phút, khách mở lịch sử mua hàng thấy dữ liệu cũ. Tới phút 50 thì đĩa chứa WAL đầy, PostgreSQL dừng hẳn. Khởi động lại xong, chưa có dòng nào được xoá cả.

## Một câu DELETE kéo theo những gì

Với database, cả câu lệnh đó là một transaction. Nó giữ khoá trên từng dòng đã xoá cho tới lúc xong, ai muốn sửa các dòng ấy phải đứng chờ. Mỗi dòng xoá còn được ghi vào nhật ký (WAL của PostgreSQL, binlog của MySQL) để replica chép theo, và 50 phút nhật ký dồn lại thì replica đuổi không kịp. Hỏng ở phút cuối thì toàn bộ công sức trước đó quay về số không.

PostgreSQL còn để lại một dòng chết cho mỗi dòng bị xoá, chờ `VACUUM` tới dọn. MySQL thì giữ bản cũ trong undo log. Cả hai đều nhẹ nhàng nếu mỗi lần chỉ có một ít.

## Mỗi chuyến một nghìn dòng

```mermaid
flowchart TD
  S["Job bắt đầu, giành lock"] --> Q["Lấy tối đa N id thoả điều kiện"]
  Q --> E{"Còn dòng nào?"}
  E -- "không" --> D["Ghi log, metric, nhả lock"]
  E -- "có" --> T["Một transaction: archive + xoá"]
  T --> P["Nghỉ ngắn"] --> Q
```

Lấy một nghìn id đủ điều kiện, chép sang bảng lưu, xoá, commit, nghỉ một chút rồi lấy tiếp. Ngày mai có người hỏi lại một đơn vừa xoá thì vẫn còn chỗ để tìm. Phải chép và xoá trong cùng một transaction, nếu không sẽ có đêm job chết ở giữa và bạn không biết dòng nào đã chép, dòng nào chưa.

PostgreSQL làm được cả hai việc trong một câu:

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

`SKIP LOCKED` bỏ qua những dòng người khác đang giữ, để tối mai xoá cũng được. `deadline` bắt job dừng trước giờ cao điểm. Dừng ở đâu cũng không sao, vì lần sau nó lại tìm theo đúng điều kiện ấy. Trong vòng lặp nên xem độ trễ của replica (`pg_stat_replication.replay_lag`), thấy tăng thì nghỉ lâu hơn 100 ms.

Trước khi chạy thật, kiểm hai thứ. Điều kiện lọc phải có index, ví dụ partial index trên `updated_at` với `WHERE status = 'INACTIVE'`. Thiếu nó thì mỗi lô lại quét cả bảng, và chia nhỏ còn tệ hơn không chia. Thứ hai là khoá ngoại: xoá bảng con trước, và xem có `ON DELETE CASCADE` không, vì một nghìn dòng cha có thể kéo theo vài chục nghìn dòng con.

Về cỡ lô, bắt đầu với 1.000, đo mỗi lô mất bao lâu, và giữ nó dưới vài giây.

## Bảng đã chia theo tháng thì gỡ cả tháng

Log, event, lịch sử truy cập là loại dữ liệu chỉ thêm vào rồi hết hạn theo ngày tạo. Chia bảng thành partition theo tháng thì dọn một tháng là gỡ nguyên partition đó. Đo trên PostgreSQL với một tháng khoảng 65.000 dòng, `DELETE` mất 316 ms và để lại rác, còn `DETACH PARTITION` mất 2 ms.

Cách này không hợp với ví dụ đầu bài. Một đơn từ ba năm trước có thể mới thành `INACTIVE` hôm qua, nên các dòng cần xoá nằm rải ở mọi tháng. Dữ liệu nghiệp vụ kiểu đó thì vẫn xoá theo lô.

Bảng lưu cũng phải có hạn của nó, không thì bạn chỉ dời đống rác sang phòng bên. Riêng dữ liệu cá nhân mà người dùng đã yêu cầu xoá thì đừng chép vào đấy.

## Đêm job không chạy

Job lỗi thì có log. Job không chạy thì chẳng có gì cả, và nhiều tháng sau người ta mới nhận ra khi đĩa sắp đầy. Vì vậy cảnh báo theo lần thành công gần nhất: chạy xong thì ghi `job_last_success_timestamp`, quá 25 giờ không thấy số mới thì báo. Kiểu cảnh báo này gọi là dead man's switch. Ghi thêm số dòng đã xoá, để đêm nào cũng xoá 0 dòng thì bạn biết điều kiện lọc có vấn đề.

Đặt lịch và khoá để hai máy không cùng chạy một job đã có ở [phần 1](https://steelreed.com/posts/cron-job/).

## Bài tập

### Bài 1: Job ngày 1 tháng 6

Yêu cầu ghi: "00:00 ngày 1 tháng 6 hằng năm, xoá các bản ghi `INACTIVE` trong hệ thống". Viết biểu thức cron và cấu hình cho nó. Rồi nghĩ xem bạn sẽ nói gì với người đưa yêu cầu.

::::deep[Lời giải Bài 1]
```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M
    batch-size: 1000
    max-duration: PT2H
```

Nếu dùng ShedLock thì đặt `lockAtMostFor = "PT3H"`, dài hơn `max-duration`, để khoá không hết hạn khi job còn chạy. Danh sách bảng xếp con trước cha.

Điều nên nói: `@Scheduled` không chạy bù. Đúng nửa đêm hôm đó mà app đang deploy thì phải chờ thêm 12 tháng. Đề nghị chạy hằng đêm lúc 2 giờ (`0 0 2 * * *`) với cùng điều kiện "INACTIVE quá 6 tháng". Mỗi đêm xoá một ít, lỡ một đêm thì đêm sau làm bù.

Nếu họ vẫn cần đúng ngày 1 tháng 6 thì hỏi lý do. Có thể sau câu đó là một quy định về lưu trữ mà cả team chưa biết.
::::

### Bài 2: Ba tháng im lặng

Dung lượng database tăng đều ba tháng nay. Tìm trong log không thấy lỗi nào của job dọn dẹp. Hoá ra từ lần sửa cấu hình cron, nó chưa chạy lần nào. Vì sao không ai được báo, và bạn thêm gì?

::::deep[Lời giải Bài 2]
Cảnh báo đang gắn với dòng lỗi trong log. Job không chạy thì không có dòng nào, nên cảnh báo cũng im.

Cho job ghi `job_last_success_timestamp` khi xong, và báo khi `now() - job_last_success_timestamp > 25h`. Thêm `rows_deleted_total` để bắt trường hợp job vẫn chạy mà không xoá gì.

Thử cảnh báo trước khi tin nó: tắt job ở môi trường thử, chờ quá hạn, xem tin nhắn có tới đúng người không.
::::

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
