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
### Mô hình của Quartz
Quartz tách **việc** (Job, JobDetail) khỏi **lịch** (Trigger). Mỗi lần chạy là một instance Job mới, nên trạng thái nằm trong **JobDataMap**, không nằm trong field.

| Thành phần | Vai trò |
| --- | --- |
| `Job` | Code nghiệp vụ, `execute(...)` |
| `JobDetail` | Job + `JobKey` + JobDataMap |
| `Trigger` | Lịch: cron, simple, múi giờ |
| `JobStore` | RAM, hoặc bảng `QRTZ_*` cho cluster |

### Hai annotation hay bị hỏi
`@DisallowConcurrentExecution` cấm chạy chồng **theo JobKey**, không theo class. Đã ghi lại JobDataMap thì gần như luôn cần cấm chạy chồng.

```java
@DisallowConcurrentExecution  // theo JobKey
@PersistJobDataAfterExecution // lưu JobDataMap
public class SyncOrdersJob extends QuartzJobBean {
  // bean được inject qua SpringBeanJobFactory
  protected void executeInternal(
      JobExecutionContext ctx) { ... }
}
```

### Quartz cluster chạy thế nào
Không có master. Mọi node dùng chung bảng `QRTZ_*` và giành **khoá dòng** `TRIGGER_ACCESS`; node nhanh tay chạy, mỗi lần kích hoạt chỉ chạy trên **một** node.

```mermaid
flowchart TD
  A["Node A"] --> L["SELECT ... FOR UPDATE trên QRTZ_LOCKS"]
  B["Node B"] --> L
  L -->|"A giành được"| F["Ghi QRTZ_FIRED_TRIGGERS, chạy job"]
  L -->|"B chờ khoá"| W["Không còn thấy trigger đó"]
  F -.->|"A chết, hết check-in"| R["Node khác chạy lại job"]
```

### Misfire: lỡ giờ thì sao
Trigger lỡ giờ quá **`misfireThreshold`** (60 giây) thì Quartz áp misfire instruction. App tắt 3 giờ, job 5 phút: chạy bù 1 lần hay 36 lần.

| Instruction | Hành vi | Hợp với |
| --- | --- | --- |
| `FIRE_ONCE_NOW` | Chạy bù một lần | Đồng bộ, dọn dẹp |
| `DO_NOTHING` | Bỏ, chờ lần kế | Tin "chào buổi sáng" |
| `IGNORE_MISFIRE_POLICY` | Chạy bù tất cả | Tính theo kỳ, cần idempotent |

### Job lớn: chia chunk
Quartz cluster **không** chia một job cho nhiều node. Job lập kế hoạch chia theo khoảng `user_id`; worker giành chunk bằng **lease** và `SKIP LOCKED`.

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

### Chọn cách chia việc
Dù chọn gì, scheduler chỉ **kích hoạt** job lập kế hoạch. 10 triệu email với quota 1.000 email/s vẫn mất gần 3 giờ.

- Bảng chunk + `SKIP LOCKED`: chỉ cần DB, xem tiến độ bằng SQL
- Mỗi chunk một message: worker scale theo hàng đợi
- Spring Batch partitioning: restart từ chỗ dừng, nặng hơn
- Rate limiter chung cho mọi worker

### Ghi nhớ
- Cluster cần JDBC JobStore và `isClustered=true` ở mọi node.
- Job phải idempotent: node chết thì job chạy lại.
- Chia chunk theo khoảng id, không theo `OFFSET`.
- Job theo kỳ lấy kỳ cần xử lý từ dữ liệu.
### Điểm phỏng vấn
- Cluster chặn chạy trùng thế nào? → Khoá dòng `QRTZ_LOCKS` với `SELECT ... FOR UPDATE`.
- Misfire là gì? → Lỡ giờ quá ngưỡng, áp chạy bù hoặc bỏ qua.
- Email 10 triệu user mất 2 ngày? → Chia chunk, worker giành lease, khoá idempotent mỗi email.
### Lỗi thường gặp
- Đồng hồ các node lệch: trigger chạy sai giờ, job chạy hai lần.
- Chạy một instance không bật cluster trỏ vào cùng bảng `QRTZ_*`.
- Đánh dấu chunk xong mà không kiểm tra `owner`, ghi đè worker đã nhận lại.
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

Job gửi email cho 10 triệu người chạy trên một pod. Mỗi email mất 17 ms, nhân lên là gần hai ngày. Team bật Quartz cluster, tăng lên 8 pod, và chờ nó còn sáu tiếng. Nó vẫn mất hai ngày. Bảy pod kia không làm gì.

Cấu hình đúng cả. Chỉ là cluster của Quartz được làm ra cho một việc khác.

## Tới giờ thì một máy chạy

Mỗi pod có một bộ lịch riêng, và tới 2 giờ sáng cả 8 bộ lịch cùng muốn chạy. Quartz cho chúng dùng chung các bảng `QRTZ_*` trong database. Pod nào khoá được dòng `TRIGGER_ACCESS` trong bảng `QRTZ_LOCKS` (bằng `SELECT … FOR UPDATE`) thì được nhận lượt đó, những pod khác tới sau và thấy lượt ấy đã có người nhận.

Các pod cũng định kỳ báo mình còn sống. Pod đang chạy job mà im quá lâu thì bị coi là chết, và job nào khai `requestRecovery()` sẽ được pod khác chạy lại từ đầu. Từ đầu, nên phần đã làm có thể bị làm lần nữa. Đồng hồ các máy lệch nhau thì còn có thể chạy lại một job vẫn đang chạy, vì vậy hãy chắc rằng NTP bật ở mọi máy.

Vậy cluster cho bạn hai thứ: không chạy trùng khi mọi việc êm, và có người thay khi một máy chết. Nếu chỉ cần thứ đầu thì `@Scheduled` với ShedLock nhẹ hơn nhiều, có ở [bài cron job](https://steelreed.com/posts/cron-job/). Quartz đáng công khi lịch được tạo lúc chạy, ví dụ mỗi khách tự chọn giờ nhận báo cáo, hoặc khi bạn cần quyết định rõ chuyện chạy bù.

## Cắt mười triệu thành một nghìn phần

Muốn 8 pod cùng làm thì phải có thứ để chia. Job của Quartz giờ chỉ lập kế hoạch: cắt người dùng theo khoảng `user_id`, 10.000 người một phần, ghi 1.000 dòng vào bảng `job_chunk` rồi kết thúc sau vài giây. Worker ở mọi pod tới bảng đó lấy từng phần về làm.

```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler mỗi node"]
  S -->|"FOR UPDATE trên QRTZ_LOCKS"| DB[("Bảng QRTZ_* chung")]
  S --> J["Job lập kế hoạch: 1 node"]
  J --> C[("job_chunk")]
  W["Worker mọi node"] -->|"SKIP LOCKED + lease"| C
```

Hai worker không được lấy cùng một phần, và worker chết giữa chừng thì phần của nó phải quay lại. Một câu SQL lo cả hai:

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

`SKIP LOCKED` làm worker thứ hai bỏ qua dòng đang bị giữ và lấy dòng kế, khỏi đứng chờ. `lease_until` là hạn giữ phần việc: quá 5 phút mà chưa xong thì người khác được lấy. 10.000 email mỗi cái 17 ms là khoảng 3 phút, nên 5 phút là vừa, còn việc dài hơn thì worker phải gia hạn trong lúc làm.

Cắt theo khoảng id, đừng dùng `LIMIT 10000 OFFSET ?`. Càng về sau `OFFSET` càng chậm, và có người bị xoá giữa chừng là cả trang bị xô, có người nhận hai lần, có người không nhận.

## Tới lúc thêm máy cũng vô ích

Tám pod mỗi pod một luồng thì còn khoảng sáu tiếng. Muốn nhanh hơn thì thêm luồng, cho tới khi chạm giới hạn của bên gửi email. Họ cho 1.000 email mỗi giây thì nhanh nhất cũng gần 3 giờ, thêm máy không giúp được nữa, và bạn cần một bộ giới hạn tốc độ dùng chung cho mọi worker.

## Job nhớ gì giữa hai lần chạy

Mỗi lần tới giờ, Quartz tạo một object job mới. Bạn lưu "đã đồng bộ tới đơn số mấy" vào một field thì lần sau field đó trống trơn. Thứ cần nhớ để trong `JobDataMap`:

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

Hai annotation ở trên đi thành cặp. `@PersistJobDataAfterExecution` ghi map lại sau khi chạy, `@DisallowConcurrentExecution` không cho lần sau bắt đầu khi lần trước chưa xong. Thiếu cái thứ hai, hai lần chạy chồng nhau sẽ ghi đè mốc của nhau.

## Máy tắt ba tiếng, job chạy mỗi 5 phút

Bật lại lúc 4 giờ sáng, 36 lần chạy đã lỡ. Trễ quá 60 giây thì Quartz gọi là misfire và hỏi bạn muốn sao. Mặc định với lịch cron là chạy bù một lần (`FIRE_ONCE_NOW`), hợp với việc đồng bộ hay dọn dẹp, vì một lần là gom hết phần tồn. `DO_NOTHING` bỏ qua và chờ lần kế, hợp với thứ quá giờ thì vô duyên. `IGNORE_MISFIRE_POLICY` chạy đủ 36 lần, mình gần như chưa thấy chỗ nào cần.

Cách chắc hơn là đừng để job dựa vào số lần chạy. Cho nó đọc từ dữ liệu xem đã làm tới đâu, rồi làm tiếp phần còn thiếu.

## Bài tập

### Bài 1: Worker quay lại sau sáu phút

AI viết phần kết thúc của worker như sau, ghi "xong thì đánh dấu DONE". Worker A nhận phần số 7, gửi được nửa chừng thì đứng 6 phút vì một đợt GC dài. Chuyện gì xảy ra tiếp theo, và bạn sửa gì?

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id;
```

::::deep[Lời giải Bài 1]
Phút thứ 5, thời hạn của A hết và worker B lấy phần số 7. Phút thứ 6, A tỉnh lại, không biết mình đã mất phần, gửi nốt rồi đánh dấu `DONE`. Nếu B chết ngay sau đó thì không ai làm lại phần này, vì nó đã `DONE`.

Chỉ người đang giữ phần mới được đánh dấu xong:

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

Được 0 dòng thì A biết mình đã mất phần và dừng lại. Cách chặn người giữ cũ như vậy gọi là fencing.

Câu SQL này không thu hồi được email đã gửi. A và B cùng gửi cho một số người, nên trước khi gửi phải ghi `campaign_id + user_id` vào một bảng có khoá duy nhất, chèn được mới gửi. Cách này chấp nhận sót một email nếu worker chết ngay sau khi chèn, với thư quảng cáo thì vẫn hơn là gửi hai lần. Test: chạy 8 worker, giết một cái đang giữ phần, rồi kiểm mọi phần đều `DONE` và không ai có hai dòng.
::::

### Bài 2: Chọn cách chạy bù

App tắt từ 1 giờ tới 4 giờ sáng. Chọn cách xử lý cho: (a) đồng bộ đơn mỗi 5 phút, (b) bản tin buổi sáng lúc 3 giờ, (c) tính lãi theo ngày lúc 2 giờ.

::::deep[Lời giải Bài 2]
(a) `FIRE_ONCE_NOW`. Một lần lúc 4 giờ lấy hết đơn kể từ mốc cuối.

(b) Bản tin trễ một tiếng thì vẫn nên gửi, trễ tới trưa thì thôi. Quartz không biết ranh giới đó, nên để chạy bù một lần và tự kiểm trong job: quá 7 giờ thì bỏ.

(c) Đừng trông vào số lần chạy bù. Job đọc ngày cuối cùng đã tính lãi, tính lần lượt từng ngày còn thiếu tới hôm qua, và bảng lãi có khoá duy nhất `(account_id, date)`. Khi đó tắt một đêm hay ba đêm đều ra đúng số, và chạy bù một lần là đủ.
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
