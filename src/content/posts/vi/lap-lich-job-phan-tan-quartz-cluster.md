---
title: "Lập lịch job phân tán: Quartz cluster, misfire và chia job lớn cho nhiều worker"
description: "Mô hình Job, JobDetail, Trigger, JobStore của Quartz, @DisallowConcurrentExecution và @PersistJobDataAfterExecution, Quartz cluster dùng JDBC JobStore và khoá dòng QRTZ_LOCKS thế nào, misfire và chạy bù, cấu hình với Spring Boot, và cách biến một job gửi email cho 10 triệu user chạy 2 ngày thành các chunk chạy song song có lease."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

:::summary
```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler mỗi node"]
  S -->|"FOR UPDATE trên QRTZ_LOCKS"| DB[("Bảng QRTZ_* chung")]
  S --> J["Job lập kế hoạch: 1 node"]
  J --> C[("job_chunk")]
  W["Worker mọi node"] -->|"SKIP LOCKED + lease"| C
```

- Quartz tách **việc** (Job, JobDetail) khỏi **lịch** (Trigger), lưu trong JobStore; mỗi lần chạy là một instance Job mới.
- Cluster: khoá dòng `QRTZ_LOCKS` để mỗi lần kích hoạt chỉ chạy trên **một** node; node chết thì node khác chạy lại.
- Misfire: lỡ giờ quá `misfireThreshold` (60 giây) thì chạy bù một lần, bỏ qua, hoặc chạy hết.
- Cluster **không** chia một job cho nhiều node: job lớn thì chia chunk, worker giành bằng lease.
- Các node phải đồng bộ giờ (NTP), nếu không trigger chạy sai giờ hoặc chạy hai lần.

**Đọc tiếp nếu:** `@Scheduled` cộng ShedLock không còn đủ: cần lịch động, chạy bù, hoặc job quá lớn cho một máy.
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

## 1. Vấn đề

Job gửi email cho 10 triệu user chạy trên một pod mất 2 ngày (17 ms mỗi email). Bật Quartz cluster với 8 pod vẫn mất 2 ngày: cluster chỉ chọn **một** node chạy job, không chia việc.

## 2. Ý chính

**Quartz** có bốn mảnh: **Job** (code), **JobDetail** (tên + `JobDataMap`), **Trigger** (khi nào chạy), **JobStore** (nơi lưu). Khác `@Scheduled`, lịch tạo lúc chạy và sống qua restart. Mỗi lần kích hoạt tạo instance Job mới, nên trạng thái để trong `JobDataMap`, không trong field.

### 2.1 Cluster chạy thế nào?

Không có master. Mọi node dùng **JDBC JobStore** trên cùng database, bật `isClustered=true`. Node nào giành được khoá dòng `TRIGGER_ACCESS` trong `QRTZ_LOCKS` (`SELECT … FOR UPDATE`) thì nhận trigger. Node định kỳ check-in; im quá lâu là bị coi chết, job có `requestsRecovery` được node khác chạy lại. Vì thế job phải **idempotent**.

Cluster để **chịu lỗi** và **không chạy trùng**, không để chia tải.

### 2.2 Lỡ giờ thì sao?

App tắt 3 giờ, job mỗi 5 phút:

| Misfire instruction (cron) | Hành vi | Hợp với |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (mặc định) | chạy bù **1** lần | đồng bộ, dọn dẹp |
| `DO_NOTHING` | bỏ lần lỡ, chờ lần kế | tin "buổi sáng" |
| `IGNORE_MISFIRE_POLICY` | chạy bù **36** lần | hiếm khi đúng |

Job theo kỳ nên đọc **kỳ cần xử lý** từ dữ liệu ("ngày cuối đã tính"), không từ giờ chạy.

### 2.3 Job lớn chia thế nào?

Scheduler chỉ kích hoạt **job lập kế hoạch**. Job đó chia theo khoảng `user_id` (10.000 user mỗi chunk), ghi vào bảng `job_chunk`. Worker trên mọi node giành chunk bằng `FOR UPDATE SKIP LOCKED` kèm **lease** (`lease_until`). Worker chết thì lease hết hạn, chunk được giành lại.

| Cách chia | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Bảng chunk + `SKIP LOCKED` | đã có DB, cần xem tiến độ bằng SQL | hàng triệu chunk, DB chính đã nặng |
| Mỗi chunk một message (SQS, Kafka) | worker scale theo hàng đợi | cần "dừng cả job", tiến độ có sẵn |

## 3. Trong Java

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

Cron của Quartz có giây ở đầu và dùng `?` cho một trong hai field ngày.

::::deep[SQL giành chunk có lease]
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

-- Chỉ chủ lease mới đánh dấu xong
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

Điều kiện `owner = :worker` là **fencing**: worker bị GC dừng lâu, quay lại sau khi mất lease, không ghi đè được. Email nó đã gửi thì không thu hồi được, nên từng email vẫn idempotent theo `campaign_id + user_id`. Quota 1.000 email/s thì 10 triệu email vẫn gần 3 giờ: cần rate limiter chung.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình Quartz JDBC, migration bảng `QRTZ_*`, code worker giành chunk.

**Tự kiểm:**

- [ ] Mọi instance trỏ vào bảng `QRTZ_*` đều bật `isClustered=true`.
- [ ] Job không giữ trạng thái trong field; job `requestsRecovery` chạy lại được.
- [ ] Có `@PersistJobDataAfterExecution` thì có `@DisallowConcurrentExecution`.
- [ ] Chia chunk theo khoảng id, không theo `OFFSET`; `complete` kiểm `owner`.

## 5. Bài tập

### Bài 1: Duyệt "đã chạy song song trên 8 node"

AI viết trong PR: "bật Quartz cluster 8 node, job gửi email giờ chạy song song, nhanh gấp 8". Job là một `QuartzJobBean` duyệt `SELECT * FROM users LIMIT 10000 OFFSET ?`. Câu nào sai, và đề xuất gì?

::::deep[Lời giải Bài 1]
- Sai: cluster chỉ cho **một** node nhận mỗi lần kích hoạt, nên vẫn tuần tự, vẫn 2 ngày.
- `OFFSET` chậm dần và lệch trang khi bảng thay đổi.
- Đề xuất: job lập kế hoạch tạo 1.000 chunk theo khoảng `user_id`; worker ở mọi node giành chunk bằng `SKIP LOCKED` + lease; gửi idempotent theo `campaign_id + user_id`; rate limiter chung theo quota nhà cung cấp email.
- Test: 8 worker, giết một worker khi đang giữ chunk; kết quả mọi chunk `DONE`, không chunk nào xong hai lần.
::::

### Bài 2: Chọn misfire instruction

App tắt từ 01:00 tới 04:00. Chọn cho: (a) đồng bộ đơn mỗi 5 phút, (b) "bản tin buổi sáng" lúc 03:00, (c) tính lãi theo ngày lúc 02:00.

::::deep[Lời giải Bài 2]
- **(a)** `FIRE_ONCE_NOW`: một lần lúc 04:00 lấy hết đơn từ mốc cuối.
- **(b)** `DO_NOTHING`, hoặc tự kiểm trong job: quá 07:00 thì bỏ.
- **(c)** Đừng dựa vào số lần chạy bù. Job đọc "ngày cuối đã tính lãi", tính tiếp từng ngày tới hôm qua, khoá duy nhất `(account_id, date)`. Khi đó `FIRE_ONCE_NOW` là đủ.
::::

## Tóm tắt

- Job, JobDetail, Trigger, JobStore; trạng thái ở `JobDataMap`.
- Cluster dùng khoá `QRTZ_LOCKS`: không chạy trùng, chịu node chết, không chia tải.
- Job phải idempotent; các node phải đồng bộ giờ.
- Misfire: chọn theo bản chất job, đọc kỳ cần xử lý từ dữ liệu.
- Job lớn: chia chunk, giành bằng `SKIP LOCKED` + lease, fencing theo `owner`.

Đọc thêm: [Cron job và @Scheduled](/posts/cron-job).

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
