---
title: "Lập lịch job phân tán: Quartz cluster, misfire và chia job lớn cho nhiều worker"
description: "Mô hình Job, JobDetail, Trigger, JobStore của Quartz, @DisallowConcurrentExecution và @PersistJobDataAfterExecution, Quartz cluster dùng JDBC JobStore và khoá dòng QRTZ_LOCKS thế nào, misfire và chạy bù, cấu hình với Spring Boot, và cách biến một job gửi email cho 10 triệu user chạy 2 ngày thành các chunk chạy song song có lease."
date: 2026-11-19
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

`@Scheduled` cộng ShedLock đủ cho "mỗi đêm chạy một job trên một pod". Cần lịch động, chạy bù khi lỡ giờ, hay job quá lớn cho một máy thì bạn cần scheduler thật và một cách chia việc. Nên đọc trước [cron job và @Scheduled](/posts/cron-job), nhất là phần chạy trên nhiều instance.

:::summary
- Quartz tách **việc** (Job, JobDetail) khỏi **lịch** (Trigger), lưu trong JobStore; mỗi lần chạy là **instance mới**.
- Trạng thái để trong JobDataMap, không trong field của Job.
- Cluster: khoá dòng `QRTZ_LOCKS` cho mỗi lần kích hoạt chạy trên **một** node; node chết thì job `requestsRecovery` chạy lại, nên phải idempotent.
- Misfire: lỡ giờ quá `misfireThreshold` (mặc định 60 giây) thì chạy bù một lần, bỏ qua, hay chạy hết.
- Cluster **không** chia một job cho nhiều node: job lớn thì chia chunk, worker giành bằng lease (`FOR UPDATE SKIP LOCKED`).
- Bẫy: đồng hồ các node lệch; cluster cần NTP, nếu không trigger chạy sai giờ hoặc node bị coi là chết.

**Hình dung:** bảng phân ca bệnh viện: lịch ghi ở sổ chung, ai đến trước ký nhận ca thì làm; ca mổ quá lớn thì trưởng khoa chia cho nhiều bác sĩ.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  T[Trigger: cron, simple] --> S[Scheduler trên mỗi node]
  S -->|"SELECT ... FOR UPDATE trên QRTZ_LOCKS"| DB[(Bảng QRTZ_* dùng chung)]
  S --> J[Job planner chạy trên 1 node]
  J -->|chia khoảng user_id| C[(Bảng job_chunk)]
  W1[Worker 1] -->|SKIP LOCKED + lease| C
  W2[Worker 2] -->|SKIP LOCKED + lease| C
  W3[Worker N] -->|SKIP LOCKED + lease| C
```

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

## 1. Mô hình của Quartz

**Ý chính:** Job là code, JobDetail là bản đăng ký có tên và dữ liệu, Trigger quyết định khi nào chạy, Scheduler điều phối bằng thread pool, JobStore lưu tất cả.

| Thành phần | Vai trò |
| --- | --- |
| `Job` | interface có `execute(JobExecutionContext)` |
| `JobDetail` | Job + `JobKey` + `JobDataMap` + cờ `durable`, `requestsRecovery` |
| `Trigger` | `CronTrigger`, `SimpleTrigger`, `CalendarIntervalTrigger` |
| `Scheduler` | Giao trigger tới hạn cho thread pool (`org.quartz.threadPool.threadCount`, Spring Boot mặc định 10) |
| `JobStore` | `RAMJobStore` (mất khi restart) hoặc JDBC JobStore (bảng `QRTZ_*`), bắt buộc cho cluster |

Khác `@Scheduled`: lịch tạo lúc chạy qua API (`scheduler.scheduleJob(...)`), sống qua restart, tạm dừng, đổi lịch, chạy ngay được.

::::deep[Chi tiết các thành phần]
- Một class Job có thể có nhiều JobDetail khác dữ liệu; một JobDetail có nhiều trigger; trigger có độ ưu tiên và múi giờ. `SimpleTrigger` lặp N lần mỗi X giây.
- JDBC JobStore còn cần để chạy bù sau restart.
- Mỗi lần trigger kích hoạt, `JobFactory` tạo **một instance mới** của class Job, nên đừng giữ trạng thái trong field. Spring Boot dùng `SpringBeanJobFactory` để inject bean vào job.
::::

### 1.1. Hai annotation hay bị hỏi

**Ý chính:** dùng `@PersistJobDataAfterExecution` thì gần như luôn cần `@DisallowConcurrentExecution`.

| Annotation | Làm gì |
| --- | --- |
| `@DisallowConcurrentExecution` | Cấm hai lần chạy **cùng một JobDetail** chồng nhau; áp theo `JobKey`, không theo class, và có hiệu lực giữa các node |
| `@PersistJobDataAfterExecution` | Ghi lại JobDataMap sau mỗi lần chạy: bộ đếm, "đồng bộ tới id nào" |

::::deep[Một Quartz job trong Spring Boot]
- Hai JobDetail cùng class (ví dụ đồng bộ hai merchant) vẫn chạy song song được. Trong cluster trạng thái "đang chạy" nằm trong database.
- Job kéo dài hơn chu kỳ: lần kích hoạt sau phải chờ, chờ quá `misfireThreshold` thì thành misfire.
- Thiếu `@DisallowConcurrentExecution` thì hai lần chạy song song ghi đè JobDataMap của nhau.

```java
@DisallowConcurrentExecution
@PersistJobDataAfterExecution
public class SyncOrdersJob extends QuartzJobBean {

    private final OrderSyncService sync;                 // inject qua SpringBeanJobFactory
    SyncOrdersJob(OrderSyncService sync) { this.sync = sync; }

    @Override
    protected void executeInternal(JobExecutionContext ctx) throws JobExecutionException {
        JobDataMap data = ctx.getJobDetail().getJobDataMap();
        long lastId = data.getLongValue("lastSyncedId");
        long newLast = sync.syncAfter(lastId, 5_000);    // idempotent: upsert theo id
        data.put("lastSyncedId", newLast);               // được ghi lại nhờ @PersistJobDataAfterExecution
    }
}

@Configuration
class QuartzJobs {
    @Bean
    JobDetail syncOrdersJob() {
        return JobBuilder.newJob(SyncOrdersJob.class)
                .withIdentity("sync-orders")
                .usingJobData("lastSyncedId", 0L)
                .storeDurably()
                .requestRecovery()                        // node chết giữa chừng thì node khác chạy lại
                .build();
    }

    @Bean
    Trigger syncOrdersTrigger(JobDetail syncOrdersJob) {
        return TriggerBuilder.newTrigger()
                .forJob(syncOrdersJob)
                .withIdentity("sync-orders-every-5m")
                .withSchedule(CronScheduleBuilder.cronSchedule("0 */5 * * * ?")
                        .inTimeZone(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"))
                        .withMisfireHandlingInstructionFireAndProceed())   // lỡ giờ: chạy bù một lần
                .build();
    }
}
```

```properties
spring.quartz.job-store-type=jdbc
spring.quartz.jdbc.initialize-schema=never          # tạo bảng QRTZ_* bằng Flyway/Liquibase
spring.quartz.properties.org.quartz.scheduler.instanceId=AUTO
spring.quartz.properties.org.quartz.jobStore.isClustered=true
spring.quartz.properties.org.quartz.threadPool.threadCount=10
```

Lưu ý: cron của Quartz có giây ở đầu và dùng `?` cho một trong hai field ngày; xem phần ba "phương ngữ" cron ở bài [cron job](/posts/cron-job).
::::

## 2. Quartz cluster chạy thế nào

**Ý chính:** không có master; node nào giành được khoá dòng `TRIGGER_ACCESS` trong `QRTZ_LOCKS` trước thì nhận trigger.

| Bước | Diễn ra |
| --- | --- |
| 1. Cấu hình | `org.quartz.jobStore.isClustered=true`, `instanceId` riêng (`AUTO`), cùng `instanceName`, cùng database |
| 2. Giành trigger | `SELECT * FROM QRTZ_LOCKS WHERE SCHED_NAME = ? AND LOCK_NAME = 'TRIGGER_ACCESS' FOR UPDATE`, đánh dấu `ACQUIRED`, ghi `QRTZ_FIRED_TRIGGERS`, commit |
| 3. Check-in | Định kỳ ghi `QRTZ_SCHEDULER_STATE` (`clusterCheckinInterval`); im quá lâu là bị coi chết |
| 4. Phục hồi | Node khác lấy lại trigger của node chết, chạy lại job `requestsRecovery=true` |

Cluster để **chịu lỗi** và **không chạy trùng**, không để chia tải: ai giành khoá trước thì nhận.

:::pitfall[Đồng hồ lệch giữa các node Quartz]{level=senior}
Node chạy nhanh 2 phút kích hoạt trigger sớm 2 phút, và node khác có thể tưởng nó chết rồi "cứu" job, khiến job chạy hai lần. Đồng bộ giờ (NTP) mọi node; container dùng giờ của host nên kiểm tra trên host.
:::

::::deep[Giới hạn của Quartz cluster]
- Node khác bị chặn ở câu `FOR UPDATE` tới khi khoá được nhả, rồi không thấy trigger đó nữa. Phân tải không đều và không đảm bảo.
- Quartz dựa vào giờ của từng node để biết trigger tới hạn và node nào lâu không check-in; tài liệu Quartz yêu cầu NTP.
- Không bao giờ chạy một instance **không bật cluster** trỏ vào cùng bảng: nó không giành khoá và sẽ chạy trùng.
- Bảng `QRTZ_*` là điểm nghẽn ở quy mô lớn: hàng nghìn trigger mỗi giây làm khoá `TRIGGER_ACCESS` thành hàng đợi. Quartz hợp với hàng trăm, hàng nghìn job theo lịch, không hợp với hàng triệu hẹn giờ riêng lẻ (dùng hàng đợi có delay hoặc timing wheel).
::::

## 3. Misfire: lỡ giờ thì sao

**Ý chính:** trigger lỡ giờ khi thread bận hết, scheduler tắt, hoặc job trước còn chạy; lỡ quá `misfireThreshold` (mặc định 60 giây) thì áp misfire instruction.

| Instruction (CronTrigger) | Hành vi | Hợp với |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (mặc định của cron) | chạy bù **một** lần ngay | đồng bộ, dọn dẹp |
| `DO_NOTHING` | bỏ các lần lỡ, chờ lần kế | tin "chào buổi sáng" |
| `IGNORE_MISFIRE_POLICY` | chạy bù **tất cả** lần lỡ | việc theo kỳ, cần idempotent theo kỳ |

App tắt 3 giờ, job mỗi 5 phút: `FIRE_ONCE_NOW` chạy 1 lần, `IGNORE_MISFIRE_POLICY` chạy 36 lần liền. Job theo kỳ nên lấy **kỳ cần xử lý** từ dữ liệu, không từ giờ chạy.

::::deep[Misfire chi tiết]
- Trigger lỡ khi job trước còn chạy là trường hợp có `@DisallowConcurrentExecution`.
- `FIRE_ONCE_NOW` là smart policy mặc định của cron, sau đó chạy theo lịch: chạy muộn tốt hơn không chạy. `DO_NOTHING` hợp cả báo cáo theo giờ đã không còn ý nghĩa. `IGNORE_MISFIRE_POLICY` chạy liên tiếp khi khởi động, cho việc không được thiếu kỳ nào.
- Ví dụ job tính phí theo ngày đọc "ngày cuối đã tính"; vậy chạy bù mấy lần cũng đúng.
::::

## 4. Job lớn: chia thành chunk cho nhiều worker

**Ý chính:** scheduler chỉ **kích hoạt** job lập kế hoạch; job đó chia chunk, worker trên mọi node giành chunk bằng lease, chết thì lease hết hạn và chunk được giành lại.

Ví dụ: gửi email cho 10 triệu user, tuần tự mất 2 ngày (khoảng 17 ms mỗi email).

| Việc | Cách làm |
| --- | --- |
| **Chia** | Theo khoảng `user_id` (10.000 user mỗi chunk → 1.000 chunk), không theo `OFFSET` |
| **Giành việc** | `SELECT … FOR UPDATE SKIP LOCKED`, đặt `owner`, `lease_until` |
| **Idempotent** | Khoá `campaign_id + user_id`, chunk làm lại không gửi trùng |
| **Tốc độ** | Quota 1.000 email/s thì 10 triệu email vẫn gần 3 giờ: rate limiter chung |
| **Theo dõi** | Chunk theo trạng thái, ETA, nút dừng |

```sql
-- Worker giành một chunk: chunk chưa ai làm, hoặc chunk có lease đã hết hạn
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker, lease_until = now() + interval '5 minutes', attempts = attempts + 1
WHERE id = (
    SELECT id FROM job_chunk
    WHERE job_id = :job AND (status = 'PENDING' OR (status = 'RUNNING' AND lease_until < now()))
    ORDER BY id
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, from_user_id, to_user_id;

-- Xong: chỉ chủ của lease mới được đánh dấu (worker bị coi là chết thì không ghi đè được)
UPDATE job_chunk SET status = 'DONE', finished_at = now()
WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

:::tradeoff[Chunk trong bảng, message trên queue, hay Spring Batch partitioning]{level=senior}
- **Bảng chunk + `SKIP LOCKED`**: chỉ cần database đã có, xem tiến độ bằng SQL; tải giành việc nằm trên DB chính.
- **Mỗi chunk một message** (Kafka, SQS, RabbitMQ): worker scale theo hàng đợi; tiến độ và "dừng cả job" phải tự làm.
- **Spring Batch** (partitioning, remote partitioning): restart từ chỗ dừng, nặng hơn; hợp ETL nhiều bước.
:::

::::deep[Chi tiết chia chunk và so sánh cách chia]
- `OFFSET` hỏng vì dữ liệu thay đổi làm lệch trang. `SKIP LOCKED` cho mỗi worker một chunk khác mà không chờ nhau.
- Idempotent bằng bảng `UNIQUE` hoặc bảng trạng thái theo user. Ví dụ tốc độ: 50 luồng song song nhưng quota là giới hạn. Nút dừng: worker kiểm tra cờ trước mỗi chunk.
- Bảng chunk hợp vài nghìn tới vài trăm nghìn chunk, dừng/chạy lại theo chunk.
- Message: retry và dead letter có sẵn (SQS/RabbitMQ); với Kafka thì số worker hữu ích không vượt số partition.
- Spring Batch có sẵn step, chunk, bảng metadata ghi tiến độ; nặng hơn để học và cấu hình.
- Dù chọn gì: scheduler (Quartz, ShedLock, Kubernetes CronJob) chỉ kích hoạt job lập kế hoạch; xem bảng so sánh các scheduler ở bài [cron job](/posts/cron-job).
::::

## Bài tập

### Bài 1: Mô phỏng worker giành chunk có lease

Chia 10 triệu user thành chunk 10.000 user. 8 worker chạy song song giành chunk; `worker-3` chết khi đang giữ chunk đầu tiên nó nhận. Sau khi lease hết hạn, chunk đó phải được làm lại. Kiểm tra: mọi chunk `DONE`, không chunk nào được đánh dấu xong hai lần.

::::deep[Lời giải Bài 1]
```java
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

/** Mô phỏng bảng job_chunk: mỗi chunk là một khoảng user_id, worker giành chunk bằng lease. */
public class ChunkedJob {
    enum Status { PENDING, RUNNING, DONE }

    static final class Chunk {
        final int id; final long fromUser; final long toUser;
        Status status = Status.PENDING; String owner; long leaseUntil; int attempts;
        Chunk(int id, long from, long to) { this.id = id; this.fromUser = from; this.toUser = to; }
    }

    private final List<Chunk> chunks = new ArrayList<>();
    private final AtomicLong clock = new AtomicLong();                  // thời gian giả lập (ms)
    private final ConcurrentHashMap<Integer, AtomicInteger> completions = new ConcurrentHashMap<>();
    static final long LEASE_MS = 5_000;

    ChunkedJob(long users, long chunkSize) {
        int id = 0;
        for (long from = 1; from <= users; from += chunkSize)
            chunks.add(new Chunk(id++, from, Math.min(users, from + chunkSize - 1)));
    }

    /** Tương đương: UPDATE job_chunk SET status='RUNNING', owner=?, lease_until=now+5s
     *  WHERE id = (SELECT id FROM job_chunk WHERE status='PENDING'
     *              OR (status='RUNNING' AND lease_until < now) LIMIT 1 FOR UPDATE SKIP LOCKED) */
    synchronized Chunk claim(String worker) {
        long now = clock.get();
        for (Chunk c : chunks) {
            boolean free = c.status == Status.PENDING || (c.status == Status.RUNNING && c.leaseUntil < now);
            if (free) {
                c.status = Status.RUNNING; c.owner = worker; c.leaseUntil = now + LEASE_MS; c.attempts++;
                return c;
            }
        }
        return null;
    }

    /** Chỉ chủ hiện tại của lease mới được đánh dấu DONE (fencing theo owner). */
    synchronized boolean complete(Chunk c, String worker) {
        if (c.status != Status.RUNNING || !worker.equals(c.owner)) return false;
        c.status = Status.DONE;
        completions.computeIfAbsent(c.id, k -> new AtomicInteger()).incrementAndGet();
        return true;
    }

    public static void main(String[] args) throws Exception {
        ChunkedJob job = new ChunkedJob(10_000_000, 10_000);              // 1.000 chunk
        AtomicBoolean crashed = new AtomicBoolean();
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int w = 1; w <= 8; w++) {
                String name = "worker-" + w;
                pool.submit(() -> {
                    Chunk c;
                    while ((c = job.claim(name)) != null) {
                        if (name.equals("worker-3") && crashed.compareAndSet(false, true)) {
                            return null;                                   // chết khi đang giữ một chunk
                        }
                        job.clock.addAndGet(1);                            // "gửi" 10.000 email
                        job.complete(c, name);
                    }
                    return null;
                });
            }
        }
        // Lease của chunk bị bỏ dở hết hạn; một vòng dọn chạy tiếp các chunk còn lại
        job.clock.addAndGet(LEASE_MS + 1);
        Chunk c;
        while ((c = job.claim("worker-recovery")) != null) job.complete(c, "worker-recovery");

        long done = job.chunks.stream().filter(x -> x.status == Status.DONE).count();
        long twice = job.completions.values().stream().filter(v -> v.get() > 1).count();
        long retried = job.chunks.stream().filter(x -> x.attempts > 1).count();
        System.out.println("chunks=" + job.chunks.size() + " done=" + done
                + " doneTwice=" + twice + " retriedAfterCrash=" + retried);
    }
}
```

Chạy `java ChunkedJob.java` (JDK 21):

```
chunks=1000 done=1000 doneTwice=0 retriedAfterCrash=1
```

`synchronized` đóng vai khoá dòng của database. `owner` trong `complete` là fencing: nếu worker-3 chỉ bị chậm (GC dài) chứ không chết thì lúc nó quay lại, chunk đã thuộc người khác và lệnh đánh dấu của nó bị từ chối. Nhưng email nó đã gửi trước đó thì không thu hồi được, nên việc gửi từng email vẫn phải idempotent theo `campaign_id + user_id`.
::::

### Bài 2: Chọn misfire instruction

Ứng dụng tắt từ 01:00 tới 04:00 để bảo trì. Chọn misfire instruction cho: (a) job đồng bộ đơn hàng mỗi 5 phút, (b) job gửi "bản tin buổi sáng" lúc 03:00, (c) job tính lãi theo ngày lúc 02:00.

::::deep[Lời giải Bài 2]
- **(a)** `FIRE_ONCE_NOW`: một lần đồng bộ lúc 04:00 lấy hết đơn từ mốc cuối cùng (lưu trong JobDataMap hoặc bảng), không cần chạy 36 lần.
- **(b)** `DO_NOTHING`: bản tin 03:00 gửi lúc 04:00 thì có thể vẫn ổn, nhưng nếu ứng dụng chỉ lên lại lúc 10:00 thì "bản tin buổi sáng" đã vô nghĩa. Nếu vẫn muốn gửi muộn có giới hạn, tự kiểm tra trong job: quá 07:00 thì bỏ.
- **(c)** Không được thiếu kỳ nào, nhưng cũng không nên dựa vào số lần Quartz chạy bù. Job đọc "ngày cuối đã tính lãi" rồi tính tiếp từng ngày tới hôm qua, mỗi ngày một transaction có khoá duy nhất `(account_id, date)`. Với cách đó `FIRE_ONCE_NOW` là đủ và chạy lại bao nhiêu lần cũng đúng.
::::

## Ghi nhớ

- [ ] Phân biệt Job, JobDetail, Trigger, JobStore; Job không giữ trạng thái trong field.
- [ ] Giải thích khoá `QRTZ_LOCKS` chống chạy trùng và vì sao cần đồng bộ giờ.
- [ ] `@DisallowConcurrentExecution` áp theo JobDetail, đi cùng `@PersistJobDataAfterExecution`.
- [ ] Chọn misfire instruction theo bản chất của job.
- [ ] Cluster không chia tải; job lớn thì chia chunk có lease.
- [ ] Chunk phải idempotent, có fencing theo `owner` và giới hạn tốc độ.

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
