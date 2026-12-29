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
### Tác hại của một câu DELETE hàng triệu dòng
Một câu `DELETE` hàng triệu dòng là một transaction rất dài, làm chậm cả database và các replica.

- Giữ lock lâu, transaction khác phải chờ
- WAL hoặc binlog tăng nhanh, gây **replication lag**, có thể đầy đĩa
- PostgreSQL để lại dead tuple, InnoDB phình undo log
- Lỗi giữa chừng thì rollback toàn bộ

### Xoá dữ liệu theo batch
Job lặp lại các bước lấy N id, archive, xoá, commit, nghỉ, tới khi hết dòng. Mỗi **batch** 500–5000 dòng là một transaction ngắn dưới vài giây.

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

### Archive và xoá trong cùng một transaction
Xoá cứng thì không lấy lại được. Bảng archive nằm cùng database thì chép và xoá là **atomic**, không dòng nào bị xoá mà chưa được lưu.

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

### Index, foreign key và giờ chạy của job xoá
Batch chỉ nhanh khi điều kiện lọc có index. Job xoá theo điều kiện nên dừng ở đâu rồi chạy lại cũng đúng.

| Cần kiểm | Cách làm |
| --- | --- |
| Index | `(status, updated_at)` hoặc partial index |
| Foreign key | Xoá bảng con trước; cẩn thận `CASCADE` |
| Thời gian | Giờ thấp điểm, dừng sau X phút |

### Khi nào gỡ partition, khi nào xoá theo batch
Bảng chia **partition** theo tháng thì chỉ cần `DETACH PARTITION` tháng cũ rồi `DROP TABLE`. Với 65.000 dòng, `DETACH` mất 2 ms, `DELETE` mất 316 ms.

| Cách | Hợp khi |
| --- | --- |
| Xoá theo batch | Mọi bảng, dữ liệu nghiệp vụ |
| `DETACH PARTITION` | Log, event, lịch sử truy cập |

### Ghi nhớ
- Dùng batch nhỏ, transaction ngắn, nghỉ giữa các batch.
- Archive và xoá trong cùng transaction.
- Không có index thì mỗi batch là một full scan.
- Cảnh báo khi lần thành công gần nhất đã quá 25 giờ.
### Điểm phỏng vấn
- Xoá 50 triệu dòng production thế nào? → Xoá theo batch có index, archive cùng transaction, giới hạn giờ chạy.
- `SKIP LOCKED` giúp gì? → Job bỏ qua dòng đang bị khoá nên không phải chờ.
- Làm sao biết cron job đã ngừng chạy? → Dùng dead man's switch theo `job_last_success_timestamp`.
### Lỗi thường gặp
- Chỉ cảnh báo theo log lỗi, trong khi job không chạy thì không có log.
- Đặt job mỗi năm một lần, lỡ một lần phải chờ 12 tháng.
- Archive cả dữ liệu cá nhân mà người dùng đã yêu cầu xoá hẳn.
::::

Bảng `orders` có 40 triệu dòng. Hệ thống xoá mềm, tức là đổi `status` thành `INACTIVE` chứ không xoá thật, nên bảng cứ thế phình ra. Một tối, team bật job dọn dẹp chỉ có một câu lệnh: xoá mọi dòng `INACTIVE` quá 6 tháng.

Câu lệnh chạy 50 phút. Trong lúc đó replica trễ 35 phút, khách mở lịch sử mua hàng thấy dữ liệu cũ. Tới phút 50 thì đĩa chứa WAL đầy, PostgreSQL dừng hẳn. Khởi động lại xong, chưa có dòng nào được xoá cả.

## Vì sao DELETE hàng triệu dòng làm trễ replica

Với database, cả câu lệnh đó là một transaction. Nó giữ khoá trên từng dòng đã xoá cho tới lúc xong, transaction khác muốn sửa các dòng ấy phải chờ. Mỗi dòng xoá còn được ghi vào nhật ký (WAL của PostgreSQL, binlog của MySQL) để replica chép theo, và 50 phút nhật ký dồn lại thì replica đuổi không kịp. Nếu lỗi ở phút cuối thì toàn bộ phần đã xoá trước đó bị rollback.

PostgreSQL còn để lại một dòng chết cho mỗi dòng bị xoá, chờ `VACUUM` tới dọn. MySQL thì giữ bản cũ trong undo log. Nếu mỗi lần chỉ xoá ít dòng thì cả hai đều xử lý kịp.

## Xoá theo batch 1.000 dòng và chép sang bảng archive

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

Trước khi chạy thật, kiểm hai thứ. Điều kiện lọc phải có index, ví dụ partial index trên `updated_at` với `WHERE status = 'INACTIVE'`. Thiếu index thì mỗi lô lại quét cả bảng, và chia lô còn chậm hơn không chia. Thứ hai là khoá ngoại: xoá bảng con trước, và xem có `ON DELETE CASCADE` không, vì một nghìn dòng cha có thể kéo theo vài chục nghìn dòng con.

Về cỡ lô, bắt đầu với 1.000, đo mỗi lô mất bao lâu, và giữ nó dưới vài giây.

## Dọn bảng partition theo tháng bằng DETACH PARTITION

Log, event, lịch sử truy cập là loại dữ liệu chỉ thêm vào rồi hết hạn theo ngày tạo. Khi bảng đã chia thành partition theo tháng, muốn dọn một tháng thì gỡ nguyên partition đó ra rồi `DROP TABLE`. Đo trên PostgreSQL với một tháng khoảng 65.000 dòng, `DELETE` mất 316 ms và để lại dòng chết, còn `DETACH PARTITION` mất 2 ms.

Cách này không hợp với ví dụ đầu bài. Một đơn từ ba năm trước có thể mới thành `INACTIVE` hôm qua, nên các dòng cần xoá nằm rải ở mọi tháng. Dữ liệu nghiệp vụ kiểu đó thì vẫn xoá theo lô.

Bảng lưu cũng phải có thời hạn xoá, không thì dữ liệu cũ chỉ chuyển từ bảng này sang bảng khác và vẫn chiếm đĩa. Riêng dữ liệu cá nhân mà người dùng đã yêu cầu xoá thì đừng chép vào đấy.

## Cảnh báo khi cron job ngừng chạy (dead man's switch)

Job lỗi thì có log. Job không chạy thì chẳng có gì cả, và nhiều tháng sau người ta mới nhận ra khi đĩa sắp đầy. Vì vậy cảnh báo theo lần thành công gần nhất: chạy xong thì ghi `job_last_success_timestamp`, quá 25 giờ không thấy số mới thì báo. Kiểu cảnh báo này gọi là dead man's switch. Ghi thêm số dòng đã xoá, để đêm nào cũng xoá 0 dòng thì bạn biết điều kiện lọc có vấn đề.

Đặt lịch và khoá để hai máy không cùng chạy một job đã có ở [phần 1](https://steelreed.com/posts/cron-job/).

## Bài tập

### Bài 1: Cron job xoá dữ liệu chạy mỗi năm một lần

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

### Bài 2: Cron job ngừng chạy ba tháng không ai biết

Dung lượng database tăng đều ba tháng nay. Tìm trong log không thấy lỗi nào của job dọn dẹp. Hoá ra từ lần sửa cấu hình cron, nó chưa chạy lần nào. Vì sao không ai được báo, và bạn thêm gì?

::::deep[Lời giải Bài 2]
Cảnh báo đang gắn với dòng lỗi trong log. Job không chạy thì không có dòng nào, nên cảnh báo không được gửi.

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
