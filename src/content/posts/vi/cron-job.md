---
title: "Cron job: biểu thức cron, @Scheduled trong Spring và chạy job an toàn trên production"
description: "Cú pháp cron của Unix, Spring và Quartz khác nhau ra sao, các bẫy của @Scheduled, chạy nhiều instance với ShedLock, xoá dữ liệu theo batch và backup trước khi xoá."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, batch-delete, idempotency]
---

Nhiều việc trong backend không đến từ request của người dùng mà phải **tự chạy theo lịch**: dọn dữ liệu cũ, gửi email tổng kết mỗi sáng, đối soát thanh toán cuối ngày, làm mới cache. **Cron job** là cách lên lịch cho những việc đó.

Bài này đi từ bài toán cụ thể, qua cú pháp biểu thức cron (và sự khác nhau rất dễ gây bug giữa Unix, Spring và Quartz), tới `@Scheduled` trong Spring Boot và những gì cần lo khi job chạy thật trên production: nhiều instance, chạy trùng, xoá hàng triệu dòng, timezone.

## 1. Bài toán

Ngữ cảnh: hệ thống đang **xoá mềm** (soft delete): khi người dùng xoá, ta chỉ đổi `status` thành `INACTIVE` chứ không xoá dòng khỏi bảng.

Vấn đề:

- Các dòng `INACTIVE` nằm trong DB **mãi mãi**.
- Bảng ngày càng phình, index to ra, query chậm dần, backup lâu hơn, tốn dung lượng.

Giải pháp: một **cron job** định kỳ **backup rồi xoá cứng** những dòng đã `INACTIVE` quá X tháng.

## 2. Cron job là gì

Cron job là một tác vụ được lên lịch để chạy **định kỳ** hoặc **vào một thời điểm xác định**. Tên gọi đến từ `cron`, daemon lập lịch của Unix.

Lợi ích:

- **Tự động hoá** việc lặp lại: backup, gửi email, đồng bộ dữ liệu, dọn dẹp.
- **Tiết kiệm công sức**: không ai phải nhớ để chạy tay.
- **Đúng giờ, nhất quán**: chạy đúng lịch, đúng cách mỗi lần (miễn là bạn xử lý được các tình huống lỗi ở phần 6).

## 3. Biểu thức cron

### Ba "phương ngữ" khác nhau

Đây là chỗ dễ sai nhất. Không có một chuẩn cron duy nhất; mỗi hệ thống hiểu hơi khác.

| | Unix crontab / Kubernetes CronJob | Spring `CronExpression` (5.3+) | Quartz |
| --- | --- | --- | --- |
| Số field | **5** | **6** | **6 hoặc 7** |
| Thứ tự | phút giờ ngày tháng thứ | **giây** phút giờ ngày tháng thứ | giây phút giờ ngày tháng thứ [năm] |
| Field năm | Không | **Không** | Có (tuỳ chọn) |
| Day-of-week dạng số | 0-7 (0 và 7 = CN) | 0-7 (0 và 7 = CN), 1 = MON | **1-7 (1 = CN)**, 2 = MON |
| `?` | Không | Có (coi như `*`) | **Bắt buộc** ở đúng một trong hai field ngày/thứ |
| `L`, `W`, `#` | Không (bản cron chuẩn) | **Có** (từ Spring 5.3) | Có |
| Đặt cả ngày-trong-tháng và thứ | **OR** (khớp một trong hai) | **AND** (khớp cả hai) | Không cho phép |
| Macro `@daily`, `@hourly`... | Có (+ `@reboot`) | Có (`@yearly`, `@monthly`, `@weekly`, `@daily`, `@midnight`, `@hourly`) | Không |

:::pitfall[Biểu thức cron không dùng chung được giữa Unix, Spring và Quartz]{level=mid}
Unix crontab có 5 field, Spring 6 field (thêm giây, không có năm), Quartz 6-7 field và đánh số thứ 1 = Chủ nhật. Ba hệ quả thực tế:

1. **Cùng một con số có thể là hai ngày khác nhau.** `5L` trong Spring là "thứ Sáu cuối tháng", trong Quartz là "thứ **Năm** cuối tháng" (vì Quartz đánh số 1 = Chủ nhật). Dùng **tên** (`MON`, `FRI`, `SAT`) thay vì số để khỏi phụ thuộc phương ngữ.
2. **Copy biểu thức giữa các hệ thống phải dịch lại.** crontab.guru là công cụ cho cú pháp Unix 5 field; dán biểu thức 6 field của Spring vào đó sẽ cho kết quả sai. Cronmaker thì sinh cú pháp Quartz.
3. Biểu thức `0 0 0 13 * FRI` trong Spring nghĩa là "nửa đêm các ngày **thứ Sáu ngày 13**" (AND); trong Unix `0 0 13 * 5` là "mọi ngày 13 **và** mọi thứ Sáu" (OR).
:::

### Các field (theo Spring)

| Vị trí | Field | Giá trị |
| --- | --- | --- |
| 1 | second | 0-59 |
| 2 | minute | 0-59 |
| 3 | hour | 0-23 |
| 4 | day-of-month | 1-31 |
| 5 | month | 1-12 hoặc `JAN`-`DEC` |
| 6 | day-of-week | 0-7 (0 và 7 là CN) hoặc `SUN`-`SAT` |

> Đính chính: tài liệu gốc mô tả cấu trúc là `[second] minute hour day-of-month month day-of-week [year]` và day-of-week là 0-6 (0 = CN). Mô tả này trộn ba phương ngữ. Với Spring: luôn có giây, **không có năm**, day-of-week chấp nhận 0-7. Với Quartz: 1-7 và 1 là Chủ nhật.

### Ký tự đặc biệt

| Ký tự | Ý nghĩa | Ví dụ (Spring) |
| --- | --- | --- |
| `*` | mọi giá trị | `*` ở field giờ: mọi giờ |
| `-` | khoảng | `9-17` ở field giờ: từ 9h tới 17h (gồm cả hai đầu) |
| `,` | danh sách | `MON,WED,FRI` |
| `/` | bước nhảy: `bắt đầu/bước` | `5/15` ở field phút: phút 5, 20, 35, 50 |
| `?` | "không quan tâm", chỉ ở ngày hoặc thứ | `0 0 0 15 5 ?`: 0h ngày 15/5, thứ mấy cũng được |
| `L` ở ngày-trong-tháng | ngày cuối tháng | `L`: 31/1, 28/2 (năm thường)... |
| `L-n` | n ngày trước ngày cuối tháng | `L-3`: tháng 31 ngày thì là ngày **28** |
| `nL` ở thứ | thứ n cuối cùng trong tháng | `FRIL` hoặc `5L`: thứ Sáu cuối tháng |
| `nW` | ngày làm việc (T2-T6) gần nhất với ngày n, **không vượt sang tháng khác** | `10W` |
| `LW` | ngày làm việc cuối cùng của tháng | |
| `d#n` | thứ d lần thứ n trong tháng | `SAT#3`: thứ Bảy thứ ba trong tháng |

:::til[`nW` trong cron không bao giờ vượt sang tháng khác]
`nW` (Spring 5.3+, Quartz) là ngày làm việc T2-T6 gần nhất với ngày n. Chi tiết về `W` với `10W`:

- Ngày 10 rơi vào T2-T6: chạy đúng ngày 10.
- Ngày 10 là thứ Bảy: chạy thứ Sáu ngày 9.
- Ngày 10 là Chủ nhật: chạy thứ Hai ngày 11.
- Trường hợp biên: `1W` mà ngày 1 là thứ Bảy thì chạy **thứ Hai ngày 3**, không lùi về tháng trước.
:::

Chi tiết về `#`: `6#3` (Spring) hay `SAT#3` là thứ Bảy thứ ba của tháng. `FRI#5` chỉ chạy ở tháng có 5 thứ Sáu; tháng nào không có thì bỏ qua.

> Về độ tin cậy của bảng trên: mình đã chạy thử từng biểu thức với `CronExpression.parse(...).next(...)` của Spring 6.2.

:::til[`L` đứng riêng ở field thứ: lỗi trong Spring, là thứ Bảy trong Quartz]
`L` đứng một mình ở field day-of-week **không hợp lệ** trong Spring (báo lỗi "No day-of-week before 'L'"), khác Quartz (ở Quartz, `L` đứng riêng ở field thứ nghĩa là thứ Bảy). Trong Spring phải ghi rõ thứ, ví dụ `FRIL` hay `5L` là thứ Sáu cuối tháng.
:::

### Ví dụ đã kiểm chứng (Spring)

| Biểu thức | Ý nghĩa |
| --- | --- |
| `* * * * * *` | mỗi giây |
| `0/30 * * * * *` | mỗi 30 giây (giây 0 và 30) |
| `0 0/5 * * * *` | mỗi 5 phút, tính từ phút 0 |
| `0 0-5/2 * * * *` | phút 0, 2, 4 của mỗi giờ |
| `0 0 0 * * *` | nửa đêm mỗi ngày |
| `0 15 10 * * *` | 10:15 mỗi ngày |
| `0 0 0-6 * * *` | mỗi giờ tròn từ 00:00 tới 06:00 (7 lần) |
| `0 0 6,18 * * *` | 06:00 và 18:00 |
| `0 0 12 * * MON-FRI` | 12:00 các ngày T2-T6 |
| `0 0 12 * * SUN` | 12:00 mỗi Chủ nhật |
| `0 0 0 1 * *` | 00:00 ngày 1 hàng tháng |
| `0 0 0 1-5 * *` | 00:00 từ ngày 1 tới ngày 5 hàng tháng |
| `0 0 0 15 3 *` | 00:00 ngày 15/3 hàng năm |
| `0 0 0 1 1 *` | 00:00 ngày 1/1 hàng năm |
| `0 0 0 * * MON#1` | 00:00 thứ Hai đầu tiên của tháng |
| `0 0 0 * * TUE#2` | 00:00 thứ Ba thứ hai của tháng |
| `0 0 12 * * MON#3` | 12:00 thứ Hai thứ ba của tháng |
| `0 0 0 10W * *` | 00:00 ngày làm việc gần nhất với ngày 10 |
| `0 0 0 L * *` | 00:00 ngày cuối tháng |
| `0 0 18 * * FRIL` | 18:00 thứ Sáu cuối cùng của tháng |
| `-` | giá trị đặc biệt mà `@Scheduled` hiểu là **tắt** job (dùng qua property); `CronExpression.parse` không nhận giá trị này |

:::pitfall[Cron của Spring không có field năm, biểu thức kiểu Quartz sẽ lỗi]{level=mid}
Các ví dụ trong tài liệu gốc có vài biểu thức **không chạy được với Spring** (`CronExpression` luôn đúng 6 field):

- `0 0 0 1 * ? 2024` và `0 0 0 1 1 ? 2024` có field năm: Spring báo "Cron expression must consist of 6 fields". Đây là cú pháp Quartz. Với Spring, nếu cần giới hạn theo năm thì kiểm tra năm trong code.
- `0 0 0 1-5 * * ?` có 7 field, sai với cả Spring lẫn Quartz. Đúng là `0 0 0 1-5 * ?` (với Spring có thể viết `0 0 0 1-5 * *`).
- `0 0 0 10W * *` chạy được với Spring nhưng **không hợp lệ với Quartz**, vì Quartz bắt buộc field thứ phải là `?` khi đã đặt ngày-trong-tháng.
- Các ví dụ dùng số cho thứ (`2#2`, `1#3`, `6#3`, `5L`) chỉ đúng nghĩa với Spring; sang Quartz sẽ lệch một ngày.
:::

## 4. `@Scheduled` trong Spring Boot

Hai bước:

1. Bật scheduling bằng `@EnableScheduling` (trên class main hoặc một class `@Configuration`).
2. Đặt `@Scheduled` lên method `void`, không tham số, nằm trong một bean.

```java
@SpringBootApplication
@EnableScheduling
public class ShopApplication { ... }

@Component
@Slf4j
public class ReportJobs {

    @Scheduled(fixedRate = 60_000)                       // mỗi 60s tính từ lúc BẮT ĐẦU lần trước
    void refreshExchangeRates() { ... }

    @Scheduled(fixedDelay = 30, timeUnit = TimeUnit.SECONDS, initialDelay = 10)
    void pollOutbox() { ... }                            // 30s sau khi lần trước KẾT THÚC

    @Scheduled(cron = "0 0 7 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
    void sendDailySummary() { ... }

    @Scheduled(cron = "${jobs.cleanup.cron:-}")          // lấy từ config, mặc định "-" = tắt
    void cleanup() { ... }
}
```

| Thuộc tính | Ý nghĩa |
| --- | --- |
| `fixedRate` | Khoảng cách giữa các lần **bắt đầu** |
| `fixedDelay` | Khoảng nghỉ tính từ lúc lần trước **kết thúc** |
| `initialDelay` | Chờ bao lâu trước lần chạy đầu |
| `cron` | Lịch theo biểu thức cron (6 field) |
| `zone` | Múi giờ để tính cron; mặc định là múi giờ của server |
| `timeUnit` | Đơn vị cho các giá trị số (mặc định milliseconds) |
| `fixedRateString`, `fixedDelayString`... | Dạng chuỗi, hỗ trợ placeholder `${...}` và ISO-8601 (`PT30S`) |

### Đính chính về `fixedRate`

:::pitfall[`fixedRate` không chạy chồng lên nhau với scheduler mặc định]{level=mid}
`@Scheduled(fixedRate = ...)` đo khoảng cách giữa các lần bắt đầu. Tài liệu gốc nói `fixedRate` chạy lại sau khoảng thời gian cố định "**không quan tâm** tác vụ trước đã xong chưa". Với scheduler mặc định thì **không đúng**:

- Spring Boot mặc định dùng `ThreadPoolTaskScheduler` (dựa trên `ScheduledThreadPoolExecutor`). Theo contract của nó, các lần chạy của **cùng một** task fixed-rate **không bao giờ chạy song song**: nếu một lần chạy lâu hơn chu kỳ, lần sau chỉ bắt đầu trễ, ngay khi lần trước xong.
- Với `cron`, Spring tính lần chạy kế tiếp **sau khi lần hiện tại kết thúc**, nên các mốc bị lỡ trong lúc job đang chạy sẽ bị **bỏ qua**, không chạy bù.

Overlap chỉ xảy ra khi bạn chủ động làm nó xảy ra:

- Method có thêm `@Async`: scheduler chỉ đẩy việc sang executor khác rồi coi như "xong".
- Bật virtual thread (`spring.threads.virtual.enabled=true`, Boot 3.2+): Boot chuyển sang `SimpleAsyncTaskScheduler`, mỗi lần chạy fixed-rate hoặc cron được đưa sang **một thread mới**, nên các lần chạy **có thể chồng nhau**. Riêng `fixedDelay` vẫn tuần tự.
:::

## 5. Các bẫy của `@Scheduled`

### Chỉ có một thread

:::pitfall[Mọi job `@Scheduled` dùng chung một thread theo mặc định]{level=mid}
Mặc định `spring.task.scheduling.pool.size=1`. **Mọi** job `@Scheduled` trong app dùng chung **một** thread. Một job dọn dữ liệu chạy 40 phút sẽ làm job gửi OTP hết hạn mỗi phút đứng chờ 40 phút.

```yaml
spring:
  task:
    scheduling:
      pool:
        size: 4
      thread-name-prefix: sched-
      shutdown:
        await-termination: true
        await-termination-period: 60s
```

Job nặng nên tự đẩy công việc sang executor riêng có giới hạn rõ ràng, để scheduler chỉ làm nhiệm vụ "bấm giờ".
:::

### Exception không làm job dừng, nhưng cũng dễ bị bỏ qua

:::pitfall[Exception trong `@Scheduled` bị log rồi nuốt, job lỗi âm thầm]{level=mid}
Với task `@Scheduled` lặp lại, exception được `ErrorHandler` mặc định **log rồi nuốt**; lần chạy sau vẫn diễn ra. Tốt ở chỗ job không chết, nhưng nếu không có metric/alert thì job có thể lỗi âm thầm hàng tuần. Hãy tự bắt lỗi ở biên job, log có ngữ cảnh, đẩy metric (Micrometer: Spring 6.1+ tự tạo observation cho `@Scheduled`).
:::

### Không chạy bù

App đang deploy hoặc đang chết đúng lúc 00:00 thì lần chạy đó **mất**. Với job chạy mỗi phút thì không sao; với job **chạy mỗi năm một lần** (như bài tập bên dưới) thì bạn phải đợi thêm một năm. Thiết kế job theo hướng "chạy thường xuyên + điều kiện dựa trên dữ liệu" sẽ tự lành hơn (xem phần bài tập).

### Chạy trên nhiều instance

:::pitfall[`@Scheduled` chạy trên mọi instance, deploy 3 pod là chạy 3 lần]{level=senior}
`@Scheduled` không biết gì về cluster. Deploy 3 pod thì job chạy **3 lần**, cùng lúc: email gửi 3 lần, đối soát ghi trùng, xoá dữ liệu tranh lock với nhau. Cần lock phân tán (ShedLock) hoặc một scheduler biết về cluster, và job vẫn phải idempotent.
:::

```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as Bảng shedlock (DB)
  Note over A,B: 00:00:00 cả hai pod cùng kích hoạt job
  A->>L: UPDATE ... SET lock_until = now()+6h WHERE name='purge' AND lock_until đã qua
  L-->>A: 1 dòng được cập nhật: có lock
  B->>L: UPDATE tương tự
  L-->>B: 0 dòng: bỏ qua lần chạy này
  A->>A: chạy job
  A->>L: nhả lock (lock_until = max(now, locked_at + lockAtLeastFor))
```

:::tradeoff[Chống chạy trùng job trên nhiều instance: ShedLock, Quartz cluster, Kubernetes CronJob]{level=senior}
`@Scheduled` chạy trên mọi instance. Các lựa chọn để chỉ một nơi chạy job:

| Cách | Ý tưởng | Đánh đổi |
| --- | --- | --- |
| **ShedLock** | Lock qua DB/Redis/ZooKeeper; instance nào giành được lock thì chạy | Đơn giản, đủ cho đa số. Chỉ đảm bảo "không chạy đồng thời", không phải scheduler phân tán thật (không chạy bù, không phân việc) |
| Quartz cluster (JDBC JobStore) | Scheduler phân tán thật, lưu trạng thái trigger trong DB | Có misfire policy (chạy bù), nhưng nặng và nhiều bảng |
| Tách worker riêng / chỉ bật trên 1 instance | Bật job qua property ở một deployment | Single point of failure |
| Kubernetes CronJob | Hạ tầng chạy một container theo lịch | Tách biệt hẳn khỏi app; có `concurrencyPolicy: Forbid`, `startingDeadlineSeconds`, `timeZone` |
| Scheduler bên ngoài (Airflow, Temporal, JobRunr, db-scheduler) | Workflow/queue có trạng thái | Mạnh nhất, nhưng thêm một hệ thống phải vận hành |
:::

Ví dụ ShedLock với JDBC:

```java
@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = "PT30M")
class SchedulingConfig {
    @Bean
    LockProvider lockProvider(DataSource dataSource) {
        return new JdbcTemplateLockProvider(
                JdbcTemplateLockProvider.Configuration.builder()
                        .withJdbcTemplate(new JdbcTemplate(dataSource))
                        .usingDbTime()          // dùng giờ của DB, tránh lệch đồng hồ giữa các pod
                        .build());
    }
}
```

```sql
CREATE TABLE shedlock (
    name       VARCHAR(64)  PRIMARY KEY,
    lock_until TIMESTAMP    NOT NULL,
    locked_at  TIMESTAMP    NOT NULL,
    locked_by  VARCHAR(255) NOT NULL
);
```

- `lockAtMostFor`: lock tự hết hạn sau thời gian này nếu pod chết giữa chừng. Phải **dài hơn** thời gian chạy thật của job, nếu không pod khác sẽ chạy song song khi job vẫn đang chạy.
- `lockAtLeastFor`: giữ lock tối thiểu bấy nhiêu, chống trường hợp job chạy quá nhanh và pod khác (đồng hồ lệch vài giây) chạy lại cùng mốc.

### Idempotency

Lock giảm khả năng chạy trùng nhưng không triệt tiêu (lock hết hạn, retry, chạy tay). Job phải **idempotent**: chạy hai lần cho cùng kết quả như một lần.

- Xoá theo **điều kiện** (`status = 'INACTIVE' AND updated_at < cutoff`) chứ không theo "danh sách id đã tính sẵn từ hôm qua".
- Ghi lại kết quả theo khoá tự nhiên (`report_date`) với UNIQUE constraint hoặc upsert.
- Gửi thông báo thì lưu bản ghi "đã gửi" với khoá (user, loại, ngày) để lần chạy sau bỏ qua.

### Timezone và giờ mùa hè

Cron được tính theo `zone`, mặc định là múi giờ của JVM (container thường để UTC). `0 0 0 1 6 *` trên server UTC sẽ chạy lúc **7 giờ sáng** giờ Việt Nam. Luôn đặt `zone` rõ ràng.

:::pitfall[Giờ mùa hè (DST) làm cron job bị bỏ qua hoặc chạy hai lần]{level=senior}
Với múi giờ có **DST** (giờ mùa hè), mình đã thử cron Spring `0 30 2 * * *` với `zone = "Europe/Berlin"`:

- Ngày chuyển sang giờ mùa hè (2:00 nhảy thẳng lên 3:00): 02:30 không tồn tại, Spring **bỏ qua** ngày đó.
- Ngày quay lại giờ chuẩn (3:00 lùi về 2:00): 02:30 xuất hiện hai lần, Spring trả về **cả hai** mốc, job **chạy hai lần**.

`Asia/Ho_Chi_Minh` không có DST nên không gặp, nhưng nếu hệ thống phục vụ nhiều nước thì tránh lên lịch trong khoảng 1h-3h sáng theo giờ địa phương, hoặc dùng UTC, và giữ job idempotent.
:::

### Test được

- Không test bằng cách đợi tới giờ. Tách logic ra service, test service như bình thường.
- Inject `Clock` thay vì gọi `LocalDateTime.now()` trực tiếp, để test được điều kiện "quá 6 tháng".
- Unit test chính biểu thức cron:

```java
@Test
void purgeRunsAtMidnightOnJuneFirst() {
    CronExpression cron = CronExpression.parse("0 0 0 1 6 *");
    LocalDateTime next = cron.next(LocalDateTime.of(2026, 6, 1, 0, 0, 1));
    assertThat(next).isEqualTo(LocalDateTime.of(2027, 6, 1, 0, 0));
}
```

## 6. Xoá dữ liệu cũ an toàn

### Đừng xoá một phát hết

```sql
-- Nguy hiểm trên bảng lớn
DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months';
```

:::pitfall[Một câu `DELETE` xoá hàng triệu dòng làm hại cả database]{level=mid}
Một câu `DELETE` xoá vài triệu dòng (ví dụ dọn các dòng `INACTIVE` cũ trong một lần) sẽ:

- Giữ một **transaction rất dài**: giữ lock trên các dòng đó, chặn các giao dịch khác đụng tới chúng.
- Sinh lượng lớn **WAL/binlog**, làm **replica bị trễ** (replication lag), có thể làm đầy đĩa.
- Với PostgreSQL, để lại hàng triệu dead tuple chờ `VACUUM`; với MySQL InnoDB, undo log phình to.
- Lỗi giữa chừng là rollback toàn bộ, mất trắng thời gian.

Cách làm đúng: xoá theo batch nhỏ, mỗi batch một transaction ngắn.
:::

### Xoá theo batch, mỗi batch một transaction

```mermaid
flowchart TD
  S[Job bắt đầu, giành lock] --> Q[Lấy tối đa N id thoả điều kiện]
  Q --> E{Còn dòng nào?}
  E -- không --> D[Ghi log, metric, nhả lock]
  E -- có --> A[Copy sang bảng archive]
  A --> X[Xoá N dòng đó]
  X --> C[Commit transaction của batch]
  C --> P[Nghỉ ngắn để DB thở]
  P --> Q
```

PostgreSQL: backup và xoá trong **cùng một câu lệnh** (cùng transaction) bằng data-modifying CTE:

```sql
WITH batch AS (
    SELECT id
    FROM products
    WHERE status = 'INACTIVE' AND updated_at < :cutoff
    ORDER BY id
    LIMIT :batchSize
    FOR UPDATE SKIP LOCKED
),
archived AS (
    INSERT INTO products_archive              -- cùng các cột như products + cột archived_at ở cuối
    SELECT p.*, now()
    FROM products p
    JOIN batch b ON b.id = p.id
    RETURNING id
)
DELETE FROM products p
USING archived a
WHERE p.id = a.id;
```

MySQL hỗ trợ `DELETE ... ORDER BY id LIMIT 1000` trực tiếp trên một bảng, nên có thể làm `INSERT INTO ... SELECT ... LIMIT` rồi `DELETE` theo cùng danh sách id trong một transaction.

Những điểm cần nghĩ:

- **Index** cho điều kiện lọc, ví dụ `(status, updated_at)` hoặc partial index `WHERE status = 'INACTIVE'`. Không có index thì mỗi batch là một full scan.
- **Kích thước batch**: 500-5000 dòng tuỳ độ rộng dòng; đo thời gian mỗi batch, giữ dưới một vài giây.
- **Khoá ngoại**: xoá bảng con trước (`order_items` trước `orders`), hoặc chỉ xoá cha khi mọi con cũng đủ điều kiện. Cẩn thận với `ON DELETE CASCADE` trên bảng lớn: một dòng cha có thể kéo theo hàng chục nghìn dòng con trong cùng transaction.
- **Giờ thấp điểm** và **giới hạn tổng thời gian chạy**: dừng sau X phút, lần sau làm tiếp. Vì xoá theo điều kiện nên tiếp tục ở đâu cũng đúng.

### Backup trước khi xoá

:::tradeoff[Backup trước khi xoá cứng: bảng archive, object storage hay backup của DB]{level=mid}
Xoá cứng là **không đảo ngược được**. Các lựa chọn:

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Bảng archive trong cùng DB (archive và xoá trong cùng transaction) | Atomic với lệnh xoá, dễ khôi phục bằng SQL | Vẫn tốn dung lượng DB chính |
| Export ra object storage (S3, GCS) dạng Parquet/CSV/JSON trước rồi mới xoá | Rẻ, tách khỏi DB chính | Không atomic: phải xác nhận file ghi xong và số dòng khớp rồi mới xoá |
| Dựa vào backup/PITR của DB | Không cần code | Khôi phục vài dòng từ backup toàn bộ rất cực |
:::

Nhớ rằng archive cũng là dữ liệu: cần **thời hạn lưu trữ** (retention) và tuân theo quy định về dữ liệu cá nhân. Dữ liệu cá nhân người dùng đã yêu cầu xoá thì có khi phải xoá hẳn chứ không được archive.

### Giải pháp thay thế ở quy mô lớn: partition

:::tradeoff[Dọn dữ liệu cũ: DROP PARTITION hay xoá theo batch]{level=senior}
Xoá theo batch (mỗi batch một transaction ngắn) dùng được với mọi bảng nhưng vẫn tốn WAL, lock và dead tuple. Nếu bảng partition theo tháng (`PARTITION BY RANGE (created_at)`), dọn dữ liệu cũ chỉ là `DETACH`/`DROP PARTITION`: gần như tức thì, không sinh dead tuple. Phù hợp với log, event, lịch sử; ít phù hợp với dữ liệu nghiệp vụ mà trạng thái `INACTIVE` không gắn với thời điểm tạo.
:::

### Quan sát được

- Log khi bắt đầu, khi kết thúc, số dòng đã archive/xoá, thời gian chạy.
- Metric: `job_last_success_timestamp`, `rows_deleted_total`, thời gian chạy.
- Alert "job không chạy thành công trong 25 giờ" (**dead man's switch**). Job lỗi thì còn có log; job **không chạy** thì chẳng có gì để log cả.

## Bài tập

### Đề

Đề (diễn đạt lại): hoàn thiện pet project; viết một job chạy vào **00:00:00 ngày 1 tháng 6 hàng năm** để xoá các bản ghi ở trạng thái `INACTIVE` trong các bảng của hệ thống.

### Lời giải

Biểu thức cron cho Spring: `0 0 0 1 6 *` (giây phút giờ ngày tháng thứ), với `zone = "Asia/Ho_Chi_Minh"`. Mình đã kiểm tra: các lần chạy kế tiếp là 01/06/2026, 01/06/2027, 01/06/2028...

Cấu hình để dễ đổi lịch mà không phải build lại:

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M          # chỉ xoá dòng INACTIVE quá 6 tháng
    batch-size: 1000
    max-duration: PT2H
```

```java
@ConfigurationProperties("jobs.purge-inactive")
public record PurgeProperties(String cron, String zone, Period retention,
                              int batchSize, Duration maxDuration) {}
```

Mỗi bảng được mô tả bằng một `PurgeTarget`; thứ tự trong danh sách là thứ tự xoá (con trước cha):

```java
public record PurgeTarget(String table, String archiveTable) {}

@Configuration
@EnableConfigurationProperties(PurgeProperties.class)
class PurgeTargets {
    @Bean
    List<PurgeTarget> purgeTargets() {
        return List.of(
                new PurgeTarget("order_items", "order_items_archive"),
                new PurgeTarget("orders", "orders_archive"),
                new PurgeTarget("products", "products_archive"),
                new PurgeTarget("categories", "categories_archive"));
    }
}
```

Service làm việc thật, mỗi batch một transaction:

```java
@Service
@Slf4j
public class InactivePurgeService {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final List<PurgeTarget> targets;
    private final PurgeProperties props;
    private final Clock clock;

    public InactivePurgeService(JdbcTemplate jdbc, PlatformTransactionManager txManager,
                                List<PurgeTarget> targets, PurgeProperties props, Clock clock) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txManager);
        this.targets = targets;
        this.props = props;
        this.clock = clock;
    }

    public void purgeAll() {
        Instant deadline = clock.instant().plus(props.maxDuration());
        OffsetDateTime cutoff = OffsetDateTime.now(clock).minus(props.retention());

        for (PurgeTarget target : targets) {
            long total = 0;
            int deleted;
            do {
                if (clock.instant().isAfter(deadline)) {
                    log.warn("Purge stopped at {} (time budget used up), {} rows so far", target.table(), total);
                    return;                                   // lần sau làm tiếp, vì xoá theo điều kiện
                }
                deleted = tx.execute(status -> purgeBatch(target, cutoff));
                total += deleted;
            } while (deleted == props.batchSize());
            log.info("Purged {} rows from {}", total, target.table());
        }
    }

    private int purgeBatch(PurgeTarget t, OffsetDateTime cutoff) {
        // Tên bảng lấy từ cấu hình nội bộ (không phải input người dùng) nên ghép chuỗi được
        String sql = """
                WITH batch AS (
                    SELECT id FROM %1$s
                    WHERE status = 'INACTIVE' AND updated_at < ?
                    ORDER BY id
                    LIMIT ?
                    FOR UPDATE SKIP LOCKED
                ),
                archived AS (
                    INSERT INTO %2$s
                    SELECT src.*, now() FROM %1$s src JOIN batch b ON b.id = src.id
                    RETURNING id
                )
                DELETE FROM %1$s src USING archived a WHERE src.id = a.id
                """.formatted(t.table(), t.archiveTable());
        return jdbc.update(sql, cutoff, props.batchSize());
    }
}
```

Job chỉ làm nhiệm vụ lên lịch và giành lock:

```java
@Component
@Slf4j
class InactivePurgeJob {
    private final InactivePurgeService service;

    InactivePurgeJob(InactivePurgeService service) {
        this.service = service;
    }

    @Scheduled(cron = "${jobs.purge-inactive.cron}", zone = "${jobs.purge-inactive.zone}")
    @SchedulerLock(name = "purge-inactive", lockAtMostFor = "PT3H", lockAtLeastFor = "PT1M")
    void run() {
        long start = System.nanoTime();
        log.info("purge-inactive started");
        try {
            service.purgeAll();
            log.info("purge-inactive finished in {} ms", (System.nanoTime() - start) / 1_000_000);
        } catch (RuntimeException e) {
            log.error("purge-inactive failed", e);   // + metric/alert
            throw e;
        }
    }
}
```

Giải thích các lựa chọn:

- **`lockAtMostFor` (3h) dài hơn `max-duration` (2h)** để lock không hết hạn khi job còn chạy.
- **Xoá theo điều kiện + batch**: chạy lại bao nhiêu lần cũng an toàn (idempotent), dừng giữa chừng không sao.
- **Archive và xoá trong cùng transaction**: không bao giờ có dòng bị xoá mà chưa được backup.

:::tradeoff[Job chạy mỗi năm một lần hay chạy hàng đêm với điều kiện dựa trên dữ liệu]{level=mid}
**Cảnh báo về thiết kế "mỗi năm một lần"** (ví dụ job xoá dữ liệu `INACTIVE` lúc 00:00 ngày 1/6): `@Scheduled` không chạy bù, nên nếu đêm 31/5 app đang deploy, phải chờ thêm 12 tháng. Mình đề xuất chạy **hàng đêm** (`0 0 2 * * *`) với cùng điều kiện "INACTIVE quá 6 tháng": mỗi lần xoá ít, tải đều, lỡ một đêm thì đêm sau bù. Nếu nghiệp vụ thật sự yêu cầu ngày 1/6, đó là câu hỏi cần làm rõ với người đưa yêu cầu (vì sao lại là 1/6? có quy định gì?).
:::

Test gợi ý: dùng Testcontainers PostgreSQL, chèn dòng `ACTIVE`, `INACTIVE` mới, `INACTIVE` cũ; inject `Clock` cố định; chạy `purgeAll()` với `batchSize = 2`; kiểm tra chỉ dòng `INACTIVE` cũ biến mất khỏi bảng chính và có mặt trong bảng archive; chạy lần hai, kiểm tra không có gì thay đổi.

## Câu hỏi phỏng vấn

### Junior

:::interview[Cron job là gì, cho vài ví dụ dùng trong backend?]{level=junior}
Tác vụ chạy theo lịch định kỳ hoặc vào thời điểm xác định. Ví dụ: dọn dữ liệu cũ, gửi email tổng kết, đối soát thanh toán cuối ngày, làm mới cache, hết hạn đơn hàng chưa thanh toán.
:::

:::interview[Biểu thức cron trong Spring có mấy field?]{level=junior}
Sáu: giây, phút, giờ, ngày trong tháng, tháng, thứ trong tuần. Không có field năm (khác Quartz), và có thêm giây so với crontab Unix 5 field.
:::

:::interview[`fixedRate` và `fixedDelay` khác nhau thế nào?]{level=junior}
`fixedRate` đo khoảng cách giữa các lần bắt đầu; `fixedDelay` đo từ lúc lần trước kết thúc tới lúc lần sau bắt đầu. Với scheduler mặc định, cả hai đều không chạy chồng lên nhau; fixed-rate bị trễ thì chạy ngay sau khi lần trước xong.
:::

:::interview[`0 0/15 9-17 * * MON-FRI` nghĩa là gì?]{level=junior}
Mỗi 15 phút (phút 0, 15, 30, 45) trong khung 9:00 tới 17:45, các ngày từ thứ Hai tới thứ Sáu.
:::

### Mid

:::interview[Tại sao một job chậm có thể làm các job khác bị trễ?]{level=mid}
Mặc định scheduler của Spring Boot chỉ có một thread, mọi `@Scheduled` dùng chung. Tăng `spring.task.scheduling.pool.size`, hoặc để job nặng tự đẩy việc sang executor riêng.
:::

:::interview[Day-of-week `1` là thứ mấy?]{level=mid}
Tuỳ hệ thống: Spring và Unix là thứ Hai, Quartz là Chủ nhật. Vì vậy nên dùng tên (`MON`) thay vì số.
:::

:::interview[Exception trong method `@Scheduled` thì sao?]{level=mid}
Với task lặp lại, ErrorHandler mặc định log rồi nuốt exception, lần chạy sau vẫn diễn ra. Cần có log/metric/alert riêng, nếu không job có thể lỗi âm thầm rất lâu.
:::

:::interview[App chết đúng lúc job đáng lẽ phải chạy, Spring có chạy bù không?]{level=mid}
Không. `@Scheduled` không lưu trạng thái, mốc bị lỡ là mất. Cần chạy bù thì dùng Quartz (misfire policy) hoặc thiết kế job chạy thường xuyên với điều kiện dựa trên dữ liệu để tự bắt kịp.
:::

### Senior

:::interview[Deploy 3 instance thì job `@Scheduled` chạy mấy lần? Xử lý thế nào?]{level=senior}
Ba lần, mỗi instance một lần. Dùng lock phân tán (ShedLock trên DB/Redis) để chỉ một instance chạy; hoặc Quartz cluster, Kubernetes CronJob với `concurrencyPolicy: Forbid`, hay worker riêng. Dù có lock, job vẫn phải idempotent vì lock có thể hết hạn hoặc job được chạy tay.
:::

:::interview[Bạn sẽ xoá 50 triệu dòng cũ khỏi một bảng production đang chạy như thế nào?]{level=senior}
Không dùng một câu DELETE. Có index cho điều kiện lọc; xoá theo batch nhỏ, mỗi batch một transaction ngắn, archive trước khi xoá trong cùng transaction; nghỉ giữa các batch, theo dõi replication lag; chạy giờ thấp điểm với giới hạn thời gian. Về lâu dài, partition theo thời gian để dọn bằng DROP PARTITION.
:::

:::interview[Cấu hình `lockAtMostFor` của ShedLock thế nào cho đúng?]{level=senior}
Phải dài hơn thời gian chạy dài nhất có thể của job, nếu không lock hết hạn giữa chừng và một instance khác chạy song song. Nhưng cũng không quá dài, vì nếu pod chết, job sẽ bị chặn tới khi lock hết hạn. Kết hợp với giới hạn thời gian chạy trong chính job.
:::

:::interview[Timezone và DST ảnh hưởng tới cron job thế nào?]{level=senior}
Cron tính theo `zone`, mặc định là múi giờ JVM (thường UTC trong container), nên phải đặt rõ. Ở múi giờ có DST, mốc rơi vào giờ bị nhảy qua sẽ không chạy, mốc rơi vào giờ lặp lại có thể chạy hai lần. Tránh khung giờ chuyển đổi, dùng UTC, và giữ job idempotent.
:::

:::interview[Khi nào bạn bỏ `@Scheduled` để dùng thứ khác?]{level=senior}
Khi cần chạy bù, lịch thay đổi lúc runtime, theo dõi lịch sử từng lần chạy, retry có kiểm soát, phân việc cho nhiều worker, hoặc workflow nhiều bước. Khi đó cân nhắc Quartz cluster, db-scheduler/JobRunr, Kubernetes CronJob, hoặc Temporal/Airflow.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| schedule | /ˈskɛdʒuːl/ | lịch, lên lịch | "The job is scheduled to run at midnight Vietnam time." |
| cron expression | /krɒn ɪkˈsprɛʃən/ | biểu thức cron | "Spring cron expressions have six fields, starting with seconds." |
| fixed rate / fixed delay | /fɪkst reɪt/ | chu kỳ cố định / khoảng nghỉ cố định | "Fixed delay waits for the previous run to finish before counting." |
| overlap | /ˌoʊvərˈlæp/ | chồng lấn | "With the default scheduler, runs of the same task don't overlap." |
| soft delete / hard delete | /sɒft dɪˈliːt/ | xoá mềm / xoá cứng | "We soft delete first and hard delete after six months." |
| purge | /pɜːrdʒ/ | dọn sạch, xoá hẳn | "A nightly job purges inactive rows older than six months." |
| archive | /ˈɑːrkaɪv/ | lưu trữ | "Rows are archived in the same transaction before they're deleted." |
| batch | /bætʃ/ | lô | "Deleting in small batches keeps transactions short." |
| distributed lock | /dɪˈstrɪbjuːtɪd lɒk/ | khoá phân tán | "We use ShedLock as a distributed lock so only one pod runs the job." |
| idempotent | /ˌaɪdɛmˈpoʊtənt/ | chạy nhiều lần cùng kết quả | "The job is idempotent, so running it twice is harmless." |
| replication lag | /ˌrɛplɪˈkeɪʃən læɡ/ | độ trễ bản sao | "A huge delete can cause replication lag on read replicas." |
| retention | /rɪˈtɛnʃən/ | thời hạn lưu giữ | "Our retention policy keeps archived data for two years." |
| misfire | /ˌmɪsˈfaɪər/ | lần chạy bị lỡ | "Quartz has misfire policies; Spring's @Scheduled simply skips missed runs." |
| off-peak hours | /ɒf piːk/ | giờ thấp điểm | "Heavy cleanup runs during off-peak hours." |
| daylight saving time | /ˈdeɪlaɪt ˈseɪvɪŋ/ | giờ mùa hè | "During the DST fallback, a 2:30 job can run twice." |
| dead man's switch | /dɛd mænz swɪtʃ/ | cảnh báo khi không có tín hiệu | "We alert if the job hasn't reported success in 25 hours." |
| time budget | /taɪm ˈbʌdʒɪt/ | giới hạn thời gian chạy | "The job stops when its time budget runs out and resumes next time." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
