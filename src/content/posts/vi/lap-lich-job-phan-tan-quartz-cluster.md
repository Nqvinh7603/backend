---
title: "Lập lịch job phân tán: Quartz cluster, misfire và chia job lớn cho nhiều worker"
description: "Job gửi email cho 10 triệu người chạy mất hai ngày, bật Quartz cluster 8 pod thì vẫn hai ngày. Bài này nói cluster thật ra lo việc gì, cách chia một job lớn cho nhiều máy cùng làm, và nên làm gì với những lần chạy bị lỡ."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

:::summary
Quartz cluster giữ cho mỗi lần tới giờ chỉ một máy chạy job, và máy đó chết thì máy khác chạy lại. Nó không chia một job cho nhiều máy, việc đó bạn tự làm bằng cách cắt thành từng phần và cho worker giành phần có thời hạn. Dù chia thế nào, job vẫn phải chịu được việc chạy hai lần.
:::

::::sheet
### Job, JobDetail, Trigger và JobStore trong Quartz
Quartz tách việc cần làm (Job, JobDetail) khỏi lịch chạy (Trigger). Mỗi lần chạy là một instance Job mới, nên trạng thái phải lưu trong **JobDataMap**.

| Thành phần | Vai trò |
| --- | --- |
| `Job` | Code nghiệp vụ, `execute(...)` |
| `JobDetail` | Job + `JobKey` + JobDataMap |
| `Trigger` | Lịch: cron, simple, múi giờ |
| `JobStore` | RAM, hoặc bảng `QRTZ_*` cho cluster |

### @DisallowConcurrentExecution chặn chạy chồng
Annotation này không cho hai lần chạy của cùng một `JobKey` chồng nhau. Job dùng `@PersistJobDataAfterExecution` gần như luôn cần nó.

```java
@DisallowConcurrentExecution  // theo JobKey
@PersistJobDataAfterExecution // lưu JobDataMap
public class SyncOrdersJob extends QuartzJobBean {
  // bean được inject qua SpringBeanJobFactory
  protected void executeInternal(
      JobExecutionContext ctx) { ... }
}
```

### Quartz cluster chọn một node bằng khoá dòng
Các node dùng chung bảng `QRTZ_*` và giành khoá dòng `TRIGGER_ACCESS`. Node giành được khoá sẽ chạy job, nên mỗi lượt chỉ chạy trên một node.

```mermaid
flowchart TD
  A["Node A"] --> L["SELECT ... FOR UPDATE trên QRTZ_LOCKS"]
  B["Node B"] --> L
  L -->|"A giành được"| F["Ghi QRTZ_FIRED_TRIGGERS, chạy job"]
  L -->|"B chờ khoá"| W["Không còn thấy trigger đó"]
  F -.->|"A chết, hết check-in"| R["Node khác chạy lại job"]
```

### Misfire instruction cho lượt chạy bị lỡ
Trigger trễ quá `misfireThreshold` (mặc định 60 giây) thì gọi là **misfire**. App tắt 3 giờ thì job chạy mỗi 5 phút lỡ 36 lượt, và misfire instruction quyết định chạy bù mấy lượt.

| Instruction | Hành vi | Hợp với |
| --- | --- | --- |
| `FIRE_ONCE_NOW` | Chạy bù một lần | Đồng bộ, dọn dẹp |
| `DO_NOTHING` | Bỏ qua, chờ lần kế | Tin "chào buổi sáng" |
| `IGNORE_MISFIRE_POLICY` | Chạy bù tất cả | Hiếm khi cần, job phải idempotent |

### Chia job lớn thành chunk với SKIP LOCKED
Quartz cluster không tự chia job. Job lập kế hoạch chia dữ liệu theo khoảng `user_id`, rồi worker nhận chunk bằng `SKIP LOCKED` và giữ trong một thời hạn (**lease**).

```sql
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker,
    lease_until = now() + interval '5 minutes'
WHERE id = (SELECT id FROM job_chunk
  WHERE status = 'PENDING'
     OR (status = 'RUNNING' AND lease_until < now())
  ORDER BY id LIMIT 1
  FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

### Bảng chunk, message queue hay Spring Batch
Scheduler chỉ kích hoạt job lập kế hoạch. Với giới hạn 1.000 email/s, 10 triệu email vẫn mất gần 3 giờ.

- Bảng chunk với `SKIP LOCKED` chỉ cần DB, xem tiến độ bằng SQL
- Message queue cho phép tăng worker theo độ dài hàng đợi
- Spring Batch partitioning chạy tiếp được từ chỗ dừng nhưng nặng hơn
- Cách nào cũng cần một rate limiter chung cho mọi worker

### Ghi nhớ
- Cluster cần JDBC JobStore và `isClustered=true` ở mọi node.
- Job phải idempotent vì job có `requestRecovery()` chạy lại khi node chết.
- Chia chunk theo khoảng id, không theo `OFFSET`.
- Job tính theo kỳ phải đọc từ dữ liệu xem còn thiếu kỳ nào.
### Điểm phỏng vấn
- Cluster chặn chạy trùng thế nào? → Các node khoá dòng trong `QRTZ_LOCKS` bằng `SELECT ... FOR UPDATE`.
- Misfire là gì? → Là lượt chạy trễ quá ngưỡng, được chạy bù hoặc bỏ qua.
- Gửi 10 triệu email mất 2 ngày thì sửa sao? → Chia chunk cho nhiều worker, mỗi email có khoá duy nhất.
### Lỗi thường gặp
- Để đồng hồ các node lệch nhau, làm trigger chạy sai giờ hoặc job chạy hai lần.
- Cho một instance không bật cluster dùng chung bảng `QRTZ_*`.
- Đánh dấu chunk xong mà không kiểm tra `owner`, ghi đè lên worker đang giữ chunk.
::::

::::lab
**Nhiệm vụ:** Viết job Quartz thu các kỳ trả góp đến hạn của MiniWallet (Phase 6, `bnpl-service`) lúc 00:05 giờ Việt Nam; hai lượt chạy cùng lúc vẫn trừ mỗi kỳ đúng một lần.

**Tự viết:** `CollectionService.collectDue`, trigger, test hai lượt song song · **Được nhờ agent:** khung `QuartzJobBean`, dữ liệu test.

1. Khai báo `JobDetail` và `CronTrigger` cùng tên `collectDueInstallments`, cron `0 5 0 * * ?`, `inTimeZone(Asia/Ho_Chi_Minh)`; gắn `@DisallowConcurrentExecution` cho job.
2. Viết `collectDue(today)`: lấy các kỳ `DUE` hoặc `OVERDUE` có `due_date <= today`, mỗi kỳ một transaction.
3. Trừ ví với key cố định `installment-{id}`: `INSERT INTO wallet_debit (idem_key, ...) ON CONFLICT DO NOTHING`, chỉ trừ số dư khi chèn được dòng.
4. Đánh dấu bằng `UPDATE installment SET status = 'PAID' WHERE id = ? AND status IN ('DUE', 'OVERDUE')`; được 1 dòng mới trả lại hạn mức.
5. Ví thiếu tiền thì không trừ; kỳ đã quá hạn thì chuyển `OVERDUE`, hôm sau thu lại.
6. Mua 900.000 đ chia 3 kỳ (ví 1.000.000 đ, hạn mức 5.000.000 đ), gọi `collectDue(2026-04-10)` từ hai thread cùng lúc, rồi gọi thêm lần thứ ba; in số dư, số dòng `wallet_debit`, trạng thái các kỳ.

### Kết quả phải thấy
```text
next fire after 2026-11-28T00:00Z = 2026-11-29T00:05+07:00[Asia/Ho_Chi_Minh] (2026-11-28T17:05Z)
2 runs at once + 1 rerun for 2026-04-10: wallet 1000000 -> 700000, wallet_debit rows = 1
installments = [PAID, DUE, DUE], credit available = 4400000 of 5000000
wallet 100000, installment 300000 due 2026-06-05: 06-05 DUE, 06-06 OVERDUE, top up 500000, 06-07 PAID, wallet 300000
```

### Thử phá
Bỏ bảng key ở bước 3 và điều kiện `AND status IN (...)` ở bước 4, thêm `Thread.sleep(200)` giữa câu `SELECT` và lúc trừ tiền để hai lượt chắc chắn chồng nhau. Chạy lại bước 6: ví còn 400000, hạn mức trả lại hai lần (4700000). `@DisallowConcurrentExecution` không cứu được khi hai node không cluster (hoặc một lần chạy tay) cùng chạy, vì nó chỉ chặn trong một scheduler hoặc một cluster.

### Agent hỏi lại bạn
- Quartz cluster đã bảo đảm mỗi lượt chỉ một node chạy, sao còn cần key và `UPDATE` có điều kiện?
- Server tắt từ 23:00 tới 01:00: lượt 00:05 có chạy không, chạy lúc nào?
- Ví là service khác: trừ tiền xong thì crash trước khi đánh dấu `PAID`. Lượt sau làm gì?
::::

Job gửi email cho 10 triệu người chạy trên một pod. Mỗi email mất 17 ms, nhân lên là gần hai ngày. Team bật Quartz cluster, tăng lên 8 pod, và chờ nó còn sáu tiếng. Nó vẫn mất hai ngày, vì bảy pod kia không làm gì.

## Quartz cluster chỉ cho một node chạy mỗi lượt

**Quartz cluster chọn một máy chạy job và cho máy khác chạy thay khi máy đó chết. Nó không chia một job cho nhiều máy.**

Các pod dùng chung bảng `QRTZ_*`. Pod nào khoá được dòng `TRIGGER_ACCESS` trong `QRTZ_LOCKS` (bằng `SELECT … FOR UPDATE`) thì nhận lượt chạy đó. Hai điều cần nhớ:

- Pod im quá lâu bị coi là chết. Job khai `requestRecovery()` được pod khác chạy lại từ đầu, nên phần đã làm có thể bị làm lần nữa.
- Đồng hồ các máy lệch nhau thì Quartz có thể chạy lại job vẫn đang chạy. Bật NTP ở mọi máy.

Chỉ cần không chạy trùng thì `@Scheduled` với ShedLock nhẹ hơn nhiều, xem [bài cron job](https://steelreed.com/posts/cron-job/). Quartz đáng dùng khi lịch được tạo lúc app đang chạy, hoặc khi cần quy định rõ cách chạy bù.

## Chia job lớn thành chunk với SKIP LOCKED và lease

**Muốn nhiều pod cùng làm thì job chỉ lập kế hoạch, ghi các phần việc vào bảng, rồi worker ở mọi pod lấy từng phần.**

```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler mỗi node"]
  S -->|"FOR UPDATE trên QRTZ_LOCKS"| DB[("Bảng QRTZ_* chung")]
  S --> J["Job lập kế hoạch: 1 node"]
  J --> C[("job_chunk")]
  W["Worker mọi node"] -->|"SKIP LOCKED + lease"| C
```

Ở đây job cắt người dùng theo khoảng `user_id`, 10.000 người một phần (chunk), ghi 1.000 dòng vào `job_chunk`. Worker lấy việc bằng một câu SQL:

```sql
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker, lease_until = now() + interval '5 minutes'
WHERE id = (
    SELECT id FROM job_chunk
    WHERE job_id = :job AND (status = 'PENDING' OR (status = 'RUNNING' AND lease_until < now()))
    ORDER BY id LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, from_user_id, to_user_id;
```

- `SKIP LOCKED`: worker thứ hai bỏ qua dòng đang bị giữ, lấy dòng kế.
- `lease_until`: hạn giữ phần việc (lease). Quá 5 phút chưa xong thì worker khác được lấy, phòng khi worker chết. Một phần mất khoảng 3 phút nên 5 là vừa, việc dài hơn thì phải gia hạn trong lúc làm.

Đừng cắt bằng `LIMIT 10000 OFFSET ?`. Càng về sau càng chậm, và có người bị xoá giữa chừng thì các trang sau lệch, một số người không nhận được email.

## Rate limiter cho giới hạn của nhà cung cấp email

**Khi đã chạm giới hạn của bên gửi email, thêm máy không giúp được nữa và mọi worker cần dùng chung một rate limiter.**

Tám pod mỗi pod một luồng thì còn khoảng sáu tiếng, thêm luồng thì nhanh hơn. Nhưng họ chỉ cho 1.000 email mỗi giây thì nhanh nhất cũng gần 3 giờ.

## Lưu trạng thái giữa hai lần chạy trong JobDataMap

**Mỗi lần chạy Quartz tạo một object job mới, nên dữ liệu cần giữ giữa hai lần phải nằm trong `JobDataMap`.**

```java
@DisallowConcurrentExecution          // theo JobKey: hai lần chạy không chồng nhau, kể cả khác node
@PersistJobDataAfterExecution         // ghi lại JobDataMap sau mỗi lần
public class SyncOrdersJob extends QuartzJobBean {
    private final OrderSyncService sync;
    SyncOrdersJob(OrderSyncService sync) { this.sync = sync; }

    @Override
    protected void executeInternal(JobExecutionContext ctx) {
        JobDataMap data = ctx.getJobDetail().getJobDataMap();
        long last = data.getLongValue("lastSyncedId");
        data.put("lastSyncedId", sync.syncAfter(last, 5_000));   // upsert theo id: idempotent
    }
}
// JobBuilder.newJob(SyncOrdersJob.class).withIdentity("sync-orders").usingJobData("lastSyncedId", 0L).storeDurably().requestRecovery()
// cronSchedule("0 */5 * * * ?").withMisfireHandlingInstructionFireAndProceed()
// spring.quartz.job-store-type=jdbc, ...jobStore.isClustered=true, ...scheduler.instanceId=AUTO
```

Dùng hai annotation cùng nhau. `@PersistJobDataAfterExecution` ghi map lại sau khi chạy. Thiếu `@DisallowConcurrentExecution` thì hai lần chạy chồng nhau sẽ ghi đè mốc của nhau.

## Misfire instruction quyết định cách chạy bù lượt bị lỡ

**Đừng để job dựa vào số lần chạy: cho nó đọc dữ liệu xem đã làm tới đâu, rồi làm tiếp phần còn thiếu.**

App tắt từ 1 giờ tới 4 giờ sáng thì job mỗi 5 phút lỡ 36 lượt. Lượt trễ quá 60 giây gọi là misfire, xử lý theo cấu hình của trigger:

| Misfire instruction | Làm gì | Hợp với |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (mặc định với cron) | Chạy bù một lần | Đồng bộ, dọn dẹp |
| `DO_NOTHING` | Bỏ qua, chờ lần kế | Việc trễ giờ thì không còn ý nghĩa |
| `IGNORE_MISFIRE_POLICY` | Chạy đủ 36 lần | Hiếm khi cần |

## Bài tập

### Bài 1: Worker hết lease vẫn đánh dấu chunk DONE

AI viết phần kết thúc của worker như sau, ghi "xong thì đánh dấu DONE". Worker A nhận phần số 7, gửi được nửa chừng thì đứng 6 phút vì một đợt GC dài. Chuyện gì xảy ra tiếp theo, và bạn sửa gì?

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id;
```

::::deep[Lời giải Bài 1]
Phút thứ 5, thời hạn của A hết và worker B lấy phần số 7. Phút thứ 6, A chạy tiếp, không biết mình đã mất phần, gửi nốt rồi đánh dấu `DONE`. Nếu B chết ngay sau đó thì không ai làm lại phần này, vì nó đã `DONE`.

Chỉ worker đang giữ phần đó mới được đánh dấu xong:

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

Được 0 dòng thì A biết mình đã mất phần và dừng lại. Cách chặn worker giữ cũ như vậy gọi là fencing.

Câu SQL này không thu hồi được email đã gửi. A và B cùng gửi cho một số người, nên trước khi gửi phải ghi `campaign_id + user_id` vào một bảng có khoá duy nhất, chèn được mới gửi. Cách này chấp nhận sót một email nếu worker chết ngay sau khi chèn, với thư quảng cáo thì vẫn hơn là gửi hai lần. Test: chạy 8 worker, giết một cái đang giữ phần, rồi kiểm mọi phần đều `DONE` và không ai có hai dòng.
::::

### Bài 2: Chọn misfire instruction cho ba job

App tắt từ 1 giờ tới 4 giờ sáng. Chọn cách xử lý cho: (a) đồng bộ đơn mỗi 5 phút, (b) bản tin buổi sáng lúc 3 giờ, (c) tính lãi theo ngày lúc 2 giờ.

::::deep[Lời giải Bài 2]
(a) `FIRE_ONCE_NOW`. Một lần lúc 4 giờ lấy hết đơn kể từ mốc cuối.

(b) Bản tin trễ một tiếng thì vẫn nên gửi, trễ tới trưa thì thôi. Quartz không biết ranh giới đó, nên để chạy bù một lần và tự kiểm trong job: quá 7 giờ thì bỏ.

(c) Đừng phụ thuộc vào số lần chạy bù. Job đọc ngày cuối cùng đã tính lãi, tính lần lượt từng ngày còn thiếu tới hôm qua, và bảng lãi có khoá duy nhất `(account_id, date)`. Khi đó tắt một đêm hay ba đêm đều ra đúng số, và chạy bù một lần là đủ.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| scheduler | /ˈskedʒ.uː.lɚ/ | bộ lập lịch | "The scheduler only triggers the planner; workers do the heavy lifting." |
| trigger | /ˈtrɪɡ.ɚ/ | lịch kích hoạt | "One job detail can have several triggers in different time zones." |
| job store | /dʒɑːb stɔːr/ | nơi lưu job và trigger | "Clustering requires the JDBC job store." |
| misfire | /ˌmɪsˈfaɪr/ | lỡ giờ chạy | "After the outage, the misfire policy fired the sync job once." |
| row lock | /roʊ lɑːk/ | khoá dòng | "Nodes compete for a row lock on QRTZ_LOCKS before acquiring triggers." |
| check-in | /ˈtʃek.ɪn/ | báo còn sống | "A node that stops checking in is considered failed." |
| chunk | /tʃʌŋk/ | phần việc nhỏ | "We split ten million users into a thousand chunks." |
| lease | /liːs/ | quyền giữ có thời hạn | "A worker holds a five-minute lease and renews it while working." |
| fencing | /ˈfen.sɪŋ/ | chặn chủ cũ | "Fencing on the owner column stops a stale worker from marking the chunk done." |
| clock skew | /klɑːk skjuː/ | đồng hồ lệch | "Clock skew between nodes can make Quartz recover a job that is still running." |
