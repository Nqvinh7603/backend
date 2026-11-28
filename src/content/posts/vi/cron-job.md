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

Dọn dữ liệu cũ, gửi email mỗi sáng, đối soát cuối ngày, làm mới cache đều phải **tự chạy theo lịch**. Bài này giúp bạn viết đúng biểu thức cron cho Unix, Spring, Quartz và tránh các bẫy của `@Scheduled` trên production. [Phần 2](/posts/xoa-du-lieu-cu-an-toan) giải trọn bài toán dọn dữ liệu: xoá hàng triệu dòng theo batch, backup trước khi xoá, partition.

:::summary
- Ba phương ngữ cron: Unix 5 field, Spring 6 (có giây, **không có năm**), Quartz 6-7 với **1 = Chủ nhật**.
- Dùng tên thứ (`MON`, `FRI`), vì `5L` ở Spring và Quartz lệch nhau một ngày.
- `fixedRate` đo giữa các lần bắt đầu, `fixedDelay` từ lúc lần trước kết thúc; mặc định cả hai **không chạy chồng**.
- Mặc định mọi `@Scheduled` dùng chung **một thread**; exception bị log rồi nuốt; mốc bị lỡ thì **mất**, không chạy bù.
- Bẫy số 1: 3 pod thì job chạy 3 lần. Dùng ShedLock (hoặc Quartz cluster, Kubernetes CronJob) và vẫn giữ job **idempotent**.
- Luôn đặt `zone`; với DST, job 02:30 có thể bị bỏ qua hoặc chạy hai lần.

**Hình dung:** `@Scheduled` như đồng hồ báo thức: lỡ giờ thì nó không reo bù, và đặt ba cái ở ba phòng thì cả ba cùng reo.
:::

::::sheet
### Cron job là gì
**Cron job** là tác vụ tự chạy **định kỳ** hoặc vào một thời điểm xác định: dọn dữ liệu cũ, gửi email mỗi sáng, đối soát cuối ngày. Tên lấy từ daemon `cron` của Unix.

- Xoá cứng dòng `INACTIVE` quá X tháng
- Gửi báo cáo 7 giờ sáng thứ Hai đến thứ Sáu
- Xoá refresh token hết hạn mỗi đêm

### Ba phương ngữ cron
Không có một chuẩn cron duy nhất, nên biểu thức **không copy được** giữa các hệ thống. Dùng **tên thứ** (`MON`, `FRI`) thay vì số.

| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Số field | 5 | 6, có giây | 6–7, có năm |
| Thứ dạng số | 0–7, 0 = CN | 0–7, 1 = MON | 1–7, 1 = CN |
| Ngày + thứ | OR | AND | Không cho |

### Lên lịch với @Scheduled
Bật `@EnableScheduling`, đặt `@Scheduled` lên method `void` không tham số. **`fixedRate`** đo giữa các lần bắt đầu, **`fixedDelay`** đo từ lúc lần trước kết thúc.

```java
@Scheduled(fixedRate = 60_000)
void refreshRates() { ... }

@Scheduled(cron = "0 0 7 * * MON-FRI",
           zone = "Asia/Ho_Chi_Minh")
void sendDailySummary() { ... }
```

### Chạy trên nhiều pod
`@Scheduled` không biết về cluster: 3 pod là chạy 3 lần. **ShedLock** dùng một dòng trong DB làm khoá, pod nào giành được thì chạy.

```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as Bảng shedlock
  A->>L: UPDATE lock_until, khi lock đã hết hạn
  L-->>A: 1 dòng: chạy job
  B->>L: UPDATE tương tự
  L-->>B: 0 dòng: bỏ qua
```

### Bẫy mặc định của @Scheduled
`@Scheduled` đơn giản nhưng **không lưu trạng thái**. Phải tự lo thread, giám sát lỗi, idempotency và timezone.

- Mọi job dùng chung **một thread**: tăng `pool.size`
- Exception bị log rồi nuốt: cần metric, alert
- Mốc bị lỡ thì mất, không chạy bù
- DST: job 02:30 bị bỏ qua hoặc chạy hai lần

### Ghi nhớ
- `5L` ở Spring là thứ Sáu, ở Quartz là thứ Năm.
- Luôn đặt `zone`, đừng dựa vào múi giờ JVM.
- `lockAtMostFor` phải dài hơn thời gian chạy thật.
- Xoá theo điều kiện, không theo danh sách id tính sẵn.
### Điểm phỏng vấn
- `fixedRate` khác `fixedDelay`? → fixedRate tính từ lúc bắt đầu, fixedDelay từ lúc kết thúc.
- Job chạy trùng trên nhiều pod? → ShedLock, Quartz cluster hoặc Kubernetes CronJob.
- Đã có lock, cần idempotent không? → Có, vì lock hết hạn, retry, chạy tay.
### Lỗi thường gặp
- Dán biểu thức 6 field của Spring vào crontab.guru.
- Job nặng chiếm thread duy nhất, job mỗi phút chờ 40 phút.
- Bật virtual thread mà nghĩ `fixedRate` vẫn không chồng nhau.
::::

## 1. Bài toán

**Ý chính:** cần một job định kỳ backup rồi xoá cứng các dòng `INACTIVE` quá X tháng.

**Xoá mềm** (soft delete) chỉ đổi `status` thành `INACTIVE`, nên dữ liệu nằm mãi trong DB: index to, query chậm, backup lâu, tốn dung lượng.

## 2. Cron job là gì

**Ý chính:** tác vụ chạy **định kỳ** hoặc **vào một thời điểm xác định**; tên lấy từ `cron`, daemon (tiến trình chạy nền) lập lịch của Unix.

Dùng cho backup, email, đồng bộ, dọn dẹp (như xoá refresh token hết hạn mỗi đêm, xem [refresh token xoay vòng](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)).

## 3. Biểu thức cron

**Ý chính:** Unix, Spring, Quartz khác nhau về số field, cách đánh số thứ và cách ghép ngày với thứ, nên biểu thức không copy qua lại được.

### Ba "phương ngữ" khác nhau

| | Unix crontab / Kubernetes CronJob | Spring `CronExpression` (5.3+) | Quartz |
| --- | --- | --- | --- |
| Số field | **5** | **6**, thêm giây ở đầu | **6 hoặc 7**, năm tuỳ chọn ở cuối |
| Day-of-week dạng số | 0-7 (0 và 7 = CN) | 0-7 (0 và 7 = CN), 1 = MON | **1-7 (1 = CN)**, 2 = MON |
| Ngày-trong-tháng + thứ | **OR** (khớp một trong hai) | **AND** (khớp cả hai) | Không cho phép |

:::pitfall[Biểu thức cron không dùng chung được giữa Unix, Spring và Quartz]{level=mid}
| Bẫy | Ví dụ |
| --- | --- |
| Cùng số, khác ngày | `5L`: Spring là thứ Sáu cuối tháng, Quartz là thứ **Năm**. Dùng **tên** (`MON`, `FRI`, `SAT`) |
| Công cụ một phương ngữ | crontab.guru chỉ hiểu Unix 5 field; Cronmaker sinh cú pháp Quartz |
| Ngày + thứ | Spring `0 0 0 13 * FRI`: **thứ Sáu ngày 13**; Unix `0 0 13 * 5`: mọi ngày 13 **và** mọi thứ Sáu |
:::

::::deep[Thứ tự field, ký tự `?`, `L`, `W`, `#`, macro và bảng field của Spring]
| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Field năm | Không | **Không** | Có (tuỳ chọn) |
| Thứ tự | phút giờ ngày tháng thứ | **giây** phút giờ ngày tháng thứ | giây phút giờ ngày tháng thứ [năm] |
| `?` | Không | Có (coi như `*`) | **Bắt buộc** ở đúng một trong hai field ngày/thứ |
| `L`, `W`, `#` | Không (bản cron chuẩn) | **Có** (từ Spring 5.3) | Có |
| Macro `@daily`, `@hourly`... | Có (+ `@reboot`) | Có (`@yearly`, `@monthly`, `@weekly`, `@daily`, `@midnight`, `@hourly`) | Không |

crontab.guru chỉ hiểu cú pháp Unix 5 field: dán biểu thức 6 field của Spring vào sẽ ra kết quả sai. `0 0 0 13 * FRI` của Spring chạy lúc nửa đêm.

Các field theo Spring:

| Vị trí | Field | Giá trị |
| --- | --- | --- |
| 1 | second | 0-59 |
| 2 | minute | 0-59 |
| 3 | hour | 0-23 |
| 4 | day-of-month | 1-31 |
| 5 | month | 1-12 hoặc `JAN`-`DEC` |
| 6 | day-of-week | 0-7 (0 và 7 là CN) hoặc `SUN`-`SAT` |

Hiểu lầm thường gặp: cấu trúc hay được ghi là `[second] minute hour day-of-month month day-of-week [year]` và day-of-week 0-6 (0 = CN), tức trộn ba phương ngữ. Spring: luôn có giây, **không có năm**, thứ nhận 0-7. Quartz: 1-7 và 1 là Chủ nhật.
::::

### Ký tự đặc biệt

| Ký tự | Ý nghĩa | Ví dụ (Spring) |
| --- | --- | --- |
| `*` | mọi giá trị | `*` ở field giờ: mọi giờ |
| `-` | khoảng | `9-17` ở field giờ: 9h tới 17h, gồm hai đầu |
| `,` | danh sách | `MON,WED,FRI` |
| `/` | bước nhảy: `bắt đầu/bước` | `5/15` ở field phút: phút 5, 20, 35, 50 |
| `?` | "không quan tâm", chỉ ở ngày hoặc thứ | `0 0 0 15 5 ?`: 0h ngày 15/5, thứ mấy cũng được |
| `L`, `W`, `#` | ngày cuối, ngày làm việc gần nhất, thứ lần thứ n | `L`, `10W`, `SAT#3` |

::::deep[Ký tự L, W, # và các trường hợp biên]
| Ký tự | Ý nghĩa | Ví dụ (Spring) |
| --- | --- | --- |
| `L` ở ngày-trong-tháng | ngày cuối tháng | `L`: 31/1, 28/2 (năm thường)... |
| `L-n` | n ngày trước ngày cuối tháng | `L-3`: tháng 31 ngày thì là ngày **28** |
| `nL` ở thứ | thứ n cuối cùng trong tháng | `FRIL` hoặc `5L`: thứ Sáu cuối tháng |
| `nW` | ngày làm việc (T2-T6) gần nhất với ngày n, **không vượt sang tháng khác** | `10W` |
| `LW` | ngày làm việc cuối cùng của tháng | |
| `d#n` | thứ d lần thứ n trong tháng | `SAT#3`: thứ Bảy thứ ba trong tháng |

:::til[`nW` trong cron không bao giờ vượt sang tháng khác]
`nW` (Spring 5.3+, Quartz) là ngày làm việc T2-T6 gần nhất với ngày n. Với `10W`:

- Ngày 10 rơi vào T2-T6: chạy đúng ngày 10.
- Ngày 10 là thứ Bảy: chạy thứ Sáu ngày 9.
- Ngày 10 là Chủ nhật: chạy thứ Hai ngày 11.
- Trường hợp biên: `1W` mà ngày 1 là thứ Bảy thì chạy **thứ Hai ngày 3**, không lùi về tháng trước.
:::

Chi tiết về `#`: `6#3` (Spring) hay `SAT#3` là thứ Bảy thứ ba của tháng. `FRI#5` chỉ chạy ở tháng có 5 thứ Sáu; tháng nào không có thì bỏ qua.

:::til[`L` đứng riêng ở field thứ: lỗi trong Spring, là thứ Bảy trong Quartz]
`L` đứng một mình ở field day-of-week **không hợp lệ** trong Spring (lỗi "No day-of-week before 'L'"). Ở Quartz, nó nghĩa là thứ Bảy. Trong Spring phải ghi rõ thứ, ví dụ `FRIL` hay `5L` là thứ Sáu cuối tháng.
:::

Về độ tin cậy: mình đã chạy thử từng biểu thức với `CronExpression.parse(...).next(...)` của Spring 6.2.
::::

### Ví dụ đã kiểm chứng (Spring)

Hay dùng: `0 0 0 * * *` (nửa đêm mỗi ngày), `0 0/5 * * * *` (mỗi 5 phút), `0 0 12 * * MON-FRI` (12:00 T2-T6), `0 0 0 1 * *` (ngày 1 hàng tháng). `-` là **tắt** job.

::::deep[20 biểu thức đã kiểm chứng và các biểu thức sai hay gặp]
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
Vài ví dụ hay gặp **không chạy được với Spring**:

- `0 0 0 1 * ? 2024` và `0 0 0 1 1 ? 2024` có field năm (cú pháp Quartz): Spring báo "Cron expression must consist of 6 fields". Cần giới hạn theo năm thì kiểm tra năm trong code.
- `0 0 0 1-5 * * ?` có 7 field, sai với cả Spring lẫn Quartz. Đúng là `0 0 0 1-5 * ?` (Spring viết được `0 0 0 1-5 * *`).
- `0 0 0 10W * *` chạy được với Spring nhưng **không hợp lệ với Quartz**, vì Quartz bắt buộc field thứ là `?` khi đã đặt ngày-trong-tháng.
- Ví dụ dùng số cho thứ (`2#2`, `1#3`, `6#3`, `5L`) chỉ đúng nghĩa với Spring; sang Quartz sẽ lệch một ngày.
:::
::::

## 4. `@Scheduled` trong Spring Boot

**Ý chính:** bật `@EnableScheduling`, đặt `@Scheduled` lên method `void`, không tham số, trong bean; chọn lịch bằng `fixedRate`, `fixedDelay` hoặc `cron`.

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

::::deep[Bảng đầy đủ các thuộc tính của @Scheduled]
| Thuộc tính | Ý nghĩa |
| --- | --- |
| `fixedRate` | Khoảng cách giữa các lần **bắt đầu** |
| `fixedDelay` | Khoảng nghỉ tính từ lúc lần trước **kết thúc** |
| `initialDelay` | Chờ bao lâu trước lần chạy đầu |
| `cron` | Lịch theo biểu thức cron (6 field) |
| `zone` | Múi giờ để tính cron; mặc định là múi giờ của server |
| `timeUnit` | Đơn vị cho các giá trị số (mặc định milliseconds) |
| `fixedRateString`, `fixedDelayString`... | Dạng chuỗi, hỗ trợ placeholder `${...}` và ISO-8601 (`PT30S`) |
::::

### Đính chính về `fixedRate`

:::pitfall[`fixedRate` không chạy chồng lên nhau với scheduler mặc định]{level=mid}
Câu "`fixedRate` chạy lại **không quan tâm** lần trước đã xong chưa" là **sai**:

| Cấu hình | Chạy chồng? |
| --- | --- |
| Mặc định (`ThreadPoolTaskScheduler`) | Không: `fixedRate` chỉ bắt đầu trễ, `cron` **bỏ qua** mốc lỡ |
| Method có thêm `@Async` | **Có** |
| Virtual thread (`spring.threads.virtual.enabled=true`, Boot 3.2+) | **Có** với `fixedRate`, `cron`; `fixedDelay` vẫn tuần tự |
:::

::::deep[Vì sao fixedRate và cron không chồng nhau, và khi nào thì có]
- Spring Boot mặc định dùng `ThreadPoolTaskScheduler` (dựa trên `ScheduledThreadPoolExecutor`). Các lần chạy của **cùng một** task fixed-rate **không bao giờ song song**: lần trước chạy lâu hơn chu kỳ thì lần sau bắt đầu ngay khi lần trước xong.
- Với `cron`, Spring tính mốc kế tiếp **sau khi lần hiện tại kết thúc**, nên các mốc lỡ trong lúc job chạy bị bỏ qua.
- `@Async`: scheduler đẩy việc sang executor khác rồi coi như "xong".
- Virtual thread: Boot chuyển sang `SimpleAsyncTaskScheduler`, mỗi lần chạy fixed-rate hoặc cron sang **một thread mới**.
::::

## 5. Các bẫy của `@Scheduled`

**Ý chính:** `@Scheduled` không lưu trạng thái, không biết về cluster; thread, lỗi, chạy trùng và timezone là việc của bạn.

### Chỉ có một thread

:::pitfall[Mọi job `@Scheduled` dùng chung một thread theo mặc định]{level=mid}
Mặc định `spring.task.scheduling.pool.size=1`: job dọn dữ liệu chạy 40 phút làm job hết hạn OTP mỗi phút đứng chờ 40 phút.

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

Job nặng nên đẩy sang executor riêng có giới hạn; scheduler chỉ "bấm giờ".
:::

### Exception không làm job dừng, nhưng cũng dễ bị bỏ qua

:::pitfall[Exception trong `@Scheduled` bị log rồi nuốt, job lỗi âm thầm]{level=mid}
`ErrorHandler` mặc định **log rồi nuốt** exception; lần sau vẫn chạy, nên thiếu alert thì job lỗi âm thầm hàng tuần. Bắt lỗi ở biên job, log có ngữ cảnh, đẩy metric (Spring 6.1+ tự tạo observation Micrometer cho `@Scheduled`).
:::

### Không chạy bù

App đang deploy hoặc chết đúng 00:00 thì lần chạy đó **mất**; job **mỗi năm một lần** ([bài tập phần 2](/posts/xoa-du-lieu-cu-an-toan#5-bài-tập)) phải đợi thêm một năm. Cách chữa: chạy thường xuyên + điều kiện dựa trên dữ liệu ([phần 2](/posts/xoa-du-lieu-cu-an-toan)).

### Chạy trên nhiều instance

:::pitfall[`@Scheduled` chạy trên mọi instance, deploy 3 pod là chạy 3 lần]{level=senior}
3 pod thì job chạy **3 lần** cùng lúc: email gửi 3 lần, đối soát ghi trùng, lệnh xoá tranh lock.
:::

**ShedLock** dùng một dòng trong DB (hoặc Redis, ZooKeeper) làm khoá: pod nào cập nhật được thì chạy, pod khác bỏ qua.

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

| Tham số | Đặt thế nào |
| --- | --- |
| `lockAtMostFor` | Lock tự hết hạn nếu pod chết giữa chừng; phải **dài hơn** thời gian chạy thật, không thì pod khác chạy song song |
| `lockAtLeastFor` | Giữ lock tối thiểu, để job quá nhanh không bị pod lệch đồng hồ vài giây chạy lại cùng mốc |

::::deep[Cấu hình ShedLock với JDBC]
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
::::

:::tradeoff[Chống chạy trùng job trên nhiều instance: ShedLock, Quartz cluster, Kubernetes CronJob]{level=senior}
| Cách | Được | Mất |
| --- | --- | --- |
| **ShedLock** | Đơn giản, đủ cho đa số | Chỉ chặn chạy đồng thời, không chạy bù, không phân việc |
| Quartz cluster (JDBC JobStore) | Scheduler phân tán thật, có misfire policy | Nặng, nhiều bảng |
| Chỉ bật trên 1 instance | Không cần thêm gì | Single point of failure |
| Kubernetes CronJob | Tách hẳn khỏi app, `concurrencyPolicy: Forbid` | Chỉ dùng được khi chạy trên Kubernetes |
| Airflow, Temporal, JobRunr, db-scheduler | Workflow có trạng thái, mạnh nhất | Thêm một hệ thống phải vận hành |
:::

ShedLock chỉ lo "một pod chạy job"; chia việc cho nhiều worker hay retry từng việc thì dùng queue.

::::deep[Chi tiết các cách chống chạy trùng, queue và Quartz cluster]
| Cách | Ý tưởng | Đánh đổi |
| --- | --- | --- |
| **ShedLock** | Lock qua DB/Redis/ZooKeeper; instance nào giành được thì chạy | Đơn giản, đủ cho đa số. Chỉ đảm bảo "không chạy đồng thời", không phải scheduler phân tán thật (không chạy bù, không phân việc) |
| Quartz cluster (JDBC JobStore) | Scheduler phân tán thật, lưu trạng thái trigger trong DB | Có misfire policy (chạy bù), nhưng nặng và nhiều bảng |
| Tách worker riêng / chỉ bật trên 1 instance | Bật job qua property ở một deployment | Single point of failure |
| Kubernetes CronJob | Hạ tầng chạy một container theo lịch | Tách hẳn khỏi app; có `concurrencyPolicy: Forbid`, `startingDeadlineSeconds`, `timeZone` |
| Scheduler bên ngoài (Airflow, Temporal, JobRunr, db-scheduler) | Workflow/queue có trạng thái | Mạnh nhất, nhưng thêm một hệ thống phải vận hành |

Cần chia nghìn việc nhỏ cho nhiều worker, retry từng việc, hay một sự kiện cho nhiều consumer thì dùng queue: bảng job với `FOR UPDATE SKIP LOCKED` hoặc message broker. Bài [Message broker và cách chọn broker](/posts/message-broker-va-cach-chon) so sánh hai hướng và có bản đầy đủ của queue dạng bảng (lease, job dọn dẹp, dead letter).

Cách Quartz cluster giành trigger qua khoá dòng, xử lý misfire và chia job lớn thành chunk có ở bài [lập lịch job phân tán với Quartz cluster](/posts/lap-lich-job-phan-tan-quartz-cluster).
::::

### Idempotency

**Idempotent**: chạy hai lần cho cùng kết quả như một lần. Lock vẫn hết hạn, vẫn có retry và chạy tay:

| Việc | Cách làm idempotent |
| --- | --- |
| Xoá | Theo **điều kiện** (`status = 'INACTIVE' AND updated_at < cutoff`), không theo "danh sách id tính sẵn từ hôm qua" |
| Ghi kết quả | Theo khoá tự nhiên (`report_date`) với UNIQUE constraint hoặc upsert |
| Gửi thông báo | Lưu bản ghi "đã gửi" khoá (user, loại, ngày), lần sau bỏ qua |

::::deep[Ví dụ đầy đủ: job trả ghế hết hạn chạy trên 4 pod]
Bài tập 2 của bài [Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi). Job trả ghế hết hạn chạy mỗi phút trên 4 pod, theo lô 1.000 dòng với `FOR UPDATE SKIP LOCKED` nên các pod chia việc thay vì chặn nhau. Điều kiện `status = 'HELD'` được kiểm tra lại sau khi khoá nên không ghế nào bị trả hai lần.
::::

### Timezone và giờ mùa hè

Cron tính theo `zone`, mặc định là múi giờ JVM (container thường là UTC): `0 0 0 1 6 *` trên server UTC chạy lúc **7 giờ sáng** giờ Việt Nam. Luôn khai báo `zone = "Asia/Ho_Chi_Minh"` (hoặc `"UTC"`).

:::pitfall[Giờ mùa hè (DST) làm cron job bị bỏ qua hoặc chạy hai lần]{level=senior}
Thử cron Spring `0 30 2 * * *` với `zone = "Europe/Berlin"` (có **DST**):

| Ngày | 02:30 | Spring |
| --- | --- | --- |
| Sang giờ mùa hè (2:00 nhảy lên 3:00) | Không tồn tại | **Bỏ qua** ngày đó |
| Về giờ chuẩn (3:00 lùi về 2:00) | Có hai lần | Trả **cả hai** mốc, job **chạy hai lần** |

`Asia/Ho_Chi_Minh` không có DST. Phục vụ nhiều nước thì tránh 01:00–03:00 giờ địa phương hoặc dùng UTC.
:::

::::deep[Timezone của JVM, OS và container]
Đừng dựa vào múi giờ JVM. Ở vùng có DST vẫn phải giữ job idempotent.

Vì sao JVM, OS và container có thể mang ba timezone khác nhau, và DST làm một ngày dài 23 hoặc 25 giờ: bài [Ngày giờ trong backend](/posts/datetime-timezone-cho-backend).
::::

### Test được

Tách logic ra service để khỏi đợi tới giờ; inject `Clock` thay vì gọi `LocalDateTime.now()` để test điều kiện "quá 6 tháng"; unit test luôn biểu thức cron:

```java
@Test
void purgeRunsAtMidnightOnJuneFirst() {
    CronExpression cron = CronExpression.parse("0 0 0 1 6 *");
    LocalDateTime next = cron.next(LocalDateTime.of(2026, 6, 1, 0, 0, 1));
    assertThat(next).isEqualTo(LocalDateTime.of(2027, 6, 1, 0, 0));
}
```

## Ghi nhớ

- [ ] Dùng tên thứ, vì `5L` lệch một ngày giữa Spring và Quartz.
- [ ] `fixedRate` chỉ chạy chồng khi có `@Async` hoặc virtual thread.
- [ ] Bốn bẫy mặc định: một thread, exception bị nuốt, không chạy bù, chạy trên mọi instance.
- [ ] `lockAtMostFor` dài hơn thời gian chạy thật; có lock vẫn giữ job idempotent.
- [ ] Luôn đặt `zone`; DST làm job 02:30 bị bỏ qua hoặc chạy hai lần.
- [ ] Unit test biểu thức cron bằng `CronExpression.next`.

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
