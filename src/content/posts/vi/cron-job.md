---
title: "Cron job: biểu thức cron và @Scheduled trong Spring Boot"
description: "Cú pháp cron của Unix, Spring và Quartz khác nhau ra sao, fixedRate vs fixedDelay, các bẫy của @Scheduled: một thread, exception bị nuốt, không chạy bù, nhiều instance với ShedLock, timezone và DST."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, idempotency]
---

> Cụm bài **Cron job**: **1. Biểu thức cron và @Scheduled** · [2. Xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan)

Nhiều việc trong backend không đến từ request của người dùng mà phải **tự chạy theo lịch**: dọn dữ liệu cũ, gửi email tổng kết mỗi sáng, đối soát thanh toán cuối ngày, làm mới cache. **Cron job** là cách lên lịch cho những việc đó.

Đây là phần 1 của cụm bài: bài toán, cú pháp biểu thức cron (và sự khác nhau rất dễ gây bug giữa Unix, Spring và Quartz), `@Scheduled` trong Spring Boot và những gì cần lo khi job chạy thật trên production: một thread dùng chung, exception bị nuốt, không chạy bù, nhiều instance, idempotency, timezone. [Phần 2](/posts/xoa-du-lieu-cu-an-toan) giải trọn bài toán dọn dữ liệu: xoá hàng triệu dòng theo batch, backup trước khi xoá, partition và bài tập hoàn chỉnh.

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
- **Đúng giờ, nhất quán**: chạy đúng lịch, đúng cách mỗi lần (miễn là bạn xử lý được các tình huống lỗi ở mục 5).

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

App đang deploy hoặc đang chết đúng lúc 00:00 thì lần chạy đó **mất**. Với job chạy mỗi phút thì không sao; với job **chạy mỗi năm một lần** (như bài tập ở [phần 2](/posts/xoa-du-lieu-cu-an-toan#bài-tập)) thì bạn phải đợi thêm một năm. Thiết kế job theo hướng "chạy thường xuyên + điều kiện dựa trên dữ liệu" sẽ tự lành hơn (xem [phần 2](/posts/xoa-du-lieu-cu-an-toan)).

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

ShedLock trả lời câu hỏi "chỉ một pod chạy job". Khi bài toán đổi thành "có hàng nghìn việc nhỏ cần chia cho nhiều worker, retry riêng từng việc, hoặc một sự kiện cần tới nhiều consumer", cron không còn là công cụ đúng: bước tiếp theo là một queue, hoặc bảng job với `FOR UPDATE SKIP LOCKED`, hoặc message broker. Bài [Message broker và cách chọn broker](/posts/message-broker-va-cach-chon) so sánh hai hướng đó và có bản đầy đủ của queue dạng bảng (lease, job dọn dẹp, dead letter).

### Idempotency

Lock giảm khả năng chạy trùng nhưng không triệt tiêu (lock hết hạn, retry, chạy tay). Job phải **idempotent**: chạy hai lần cho cùng kết quả như một lần.

- Xoá theo **điều kiện** (`status = 'INACTIVE' AND updated_at < cutoff`) chứ không theo "danh sách id đã tính sẵn từ hôm qua".
- Ghi lại kết quả theo khoá tự nhiên (`report_date`) với UNIQUE constraint hoặc upsert.
- Gửi thông báo thì lưu bản ghi "đã gửi" với khoá (user, loại, ngày) để lần chạy sau bỏ qua.

Một ví dụ đầy đủ cho job vừa chạy trên nhiều pod vừa idempotent là bài tập 2 của bài [Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi): job trả ghế hết hạn chạy mỗi phút trên 4 pod, xử lý theo lô 1.000 dòng với `FOR UPDATE SKIP LOCKED` nên các pod chia nhau việc thay vì chặn nhau, và điều kiện `status = 'HELD'` được kiểm tra lại sau khi khoá nên không ghế nào bị trả hai lần.

### Timezone và giờ mùa hè

Cron được tính theo `zone`, mặc định là múi giờ của JVM (container thường để UTC). `0 0 0 1 6 *` trên server UTC sẽ chạy lúc **7 giờ sáng** giờ Việt Nam. Luôn đặt `zone` rõ ràng.

:::pitfall[Giờ mùa hè (DST) làm cron job bị bỏ qua hoặc chạy hai lần]{level=senior}
Với múi giờ có **DST** (giờ mùa hè), mình đã thử cron Spring `0 30 2 * * *` với `zone = "Europe/Berlin"`:

- Ngày chuyển sang giờ mùa hè (2:00 nhảy thẳng lên 3:00): 02:30 không tồn tại, Spring **bỏ qua** ngày đó.
- Ngày quay lại giờ chuẩn (3:00 lùi về 2:00): 02:30 xuất hiện hai lần, Spring trả về **cả hai** mốc, job **chạy hai lần**.

`Asia/Ho_Chi_Minh` không có DST nên không gặp, nhưng nếu hệ thống phục vụ nhiều nước thì tránh lên lịch trong khoảng 1h-3h sáng theo giờ địa phương, hoặc dùng UTC, và giữ job idempotent.
:::

Ghi chú: tóm lại hai quy tắc, luôn khai báo `@Scheduled(cron = "...", zone = "Asia/Ho_Chi_Minh")` (hoặc `zone = "UTC"`) thay vì dựa vào timezone của JVM, và ở vùng có DST thì không đặt job vào khoảng 01:00–03:00 giờ địa phương. Lý do vì sao JVM, OS và container có thể mang ba timezone khác nhau, cùng cách DST làm một ngày dài 23 hoặc 25 giờ, ở bài [Ngày giờ trong backend](/posts/datetime-timezone-cho-backend).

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
| distributed lock | /dɪˈstrɪbjuːtɪd lɒk/ | khoá phân tán | "We use ShedLock as a distributed lock so only one pod runs the job." |
| idempotent | /ˌaɪdɛmˈpoʊtənt/ | chạy nhiều lần cùng kết quả | "The job is idempotent, so running it twice is harmless." |
| misfire | /ˌmɪsˈfaɪər/ | lần chạy bị lỡ | "Quartz has misfire policies; Spring's @Scheduled simply skips missed runs." |
| daylight saving time | /ˈdeɪlaɪt ˈseɪvɪŋ/ | giờ mùa hè | "During the DST fallback, a 2:30 job can run twice." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
