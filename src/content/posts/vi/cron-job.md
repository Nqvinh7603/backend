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

Nhiều việc backend phải **tự chạy theo lịch**: dọn dữ liệu cũ, gửi email mỗi sáng, đối soát thanh toán cuối ngày, làm mới cache. Đọc xong, bạn viết đúng biểu thức cron cho Unix, Spring và Quartz, và biết các bẫy của `@Scheduled` khi chạy thật trên production. [Phần 2](/posts/xoa-du-lieu-cu-an-toan) giải trọn bài toán dọn dữ liệu: xoá hàng triệu dòng theo batch, backup trước khi xoá, partition và bài tập hoàn chỉnh.

:::summary
- Ba phương ngữ cron: Unix 5 field, Spring 6 field (có giây, **không có năm**), Quartz 6-7 field và đánh số **1 = Chủ nhật**.
- Dùng tên thứ (`MON`, `FRI`) thay vì số, vì `5L` ở Spring và Quartz lệch nhau một ngày.
- `fixedRate` đo giữa các lần bắt đầu, `fixedDelay` đo từ lúc lần trước kết thúc; với scheduler mặc định cả hai **không chạy chồng**.
- Mặc định mọi `@Scheduled` dùng chung **một thread**; exception bị log rồi nuốt; mốc bị lỡ thì **mất**, không chạy bù.
- Bẫy số 1: deploy 3 pod thì job chạy 3 lần. Dùng ShedLock (hoặc Quartz cluster, Kubernetes CronJob) và vẫn giữ job **idempotent**.
- Luôn đặt `zone`; ở vùng có DST, job lúc 02:30 có thể bị bỏ qua hoặc chạy hai lần.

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

**Ý chính:** dữ liệu xoá mềm nằm trong DB mãi mãi, nên cần một job định kỳ backup rồi xoá cứng những dòng đã `INACTIVE` quá X tháng.

**Xoá mềm** (soft delete) nghĩa là khi người dùng xoá, ta chỉ đổi `status` thành `INACTIVE` chứ không xoá dòng. Bảng phình dần: index to, query chậm, backup lâu, tốn dung lượng.

## 2. Cron job là gì

**Ý chính:** cron job là tác vụ được lên lịch chạy **định kỳ** hoặc **vào một thời điểm xác định**. Tên lấy từ `cron`, daemon (tiến trình chạy nền) lập lịch của Unix.

- **Tự động hoá** việc lặp lại (backup, email, đồng bộ, dọn dẹp): không ai phải nhớ chạy tay. Hai ví dụ dọn dẹp ở bài khác: xoá file mồ côi khi transaction rollback sau lúc đã ghi file ([upload file trong Spring MVC](/posts/upload-file-spring-mvc)) và xoá refresh token hết hạn mỗi đêm ([refresh token xoay vòng](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)).
- **Đúng giờ, nhất quán**, miễn là bạn xử lý các tình huống lỗi ở mục 5.

## 3. Biểu thức cron

**Ý chính:** không có một chuẩn cron duy nhất. Unix, Spring và Quartz khác nhau về số field, cách đánh số thứ và cách kết hợp ngày với thứ, nên một biểu thức không copy được giữa các hệ thống.

### Ba "phương ngữ" khác nhau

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
1. **Cùng một con số có thể là hai ngày khác nhau.** `5L` ở Spring là "thứ Sáu cuối tháng", ở Quartz là "thứ **Năm** cuối tháng". Dùng **tên** (`MON`, `FRI`, `SAT`) để khỏi phụ thuộc phương ngữ.
2. **Copy giữa các hệ thống phải dịch lại.** crontab.guru chỉ hiểu cú pháp Unix 5 field; dán biểu thức 6 field của Spring vào sẽ ra kết quả sai. Cronmaker thì sinh cú pháp Quartz.
3. **Ngày và thứ kết hợp khác nhau.** Spring `0 0 0 13 * FRI` là "nửa đêm **thứ Sáu ngày 13**" (AND); Unix `0 0 13 * 5` là "mọi ngày 13 **và** mọi thứ Sáu" (OR).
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

> Đính chính: tài liệu gốc ghi cấu trúc `[second] minute hour day-of-month month day-of-week [year]` và day-of-week 0-6 (0 = CN), tức trộn ba phương ngữ. Spring: luôn có giây, **không có năm**, thứ nhận 0-7. Quartz: 1-7 và 1 là Chủ nhật.

### Ký tự đặc biệt

| Ký tự | Ý nghĩa | Ví dụ (Spring) |
| --- | --- | --- |
| `*` | mọi giá trị | `*` ở field giờ: mọi giờ |
| `-` | khoảng | `9-17` ở field giờ: từ 9h tới 17h (gồm cả hai đầu) |
| `,` | danh sách | `MON,WED,FRI` |
| `/` | bước nhảy: `bắt đầu/bước` | `5/15` ở field phút: phút 5, 20, 35, 50 |
| `?` | "không quan tâm", chỉ ở ngày hoặc thứ | `0 0 0 15 5 ?`: 0h ngày 15/5, thứ mấy cũng được |
| `L`, `W`, `#` | ngày cuối, ngày làm việc gần nhất, thứ lần thứ n | `L`, `10W`, `SAT#3` (chi tiết bên dưới) |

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

Vài biểu thức hay dùng: `0 0 0 * * *` (nửa đêm mỗi ngày), `0 0/5 * * * *` (mỗi 5 phút), `0 0 12 * * MON-FRI` (12:00 T2-T6), `0 0 0 1 * *` (00:00 ngày 1 hàng tháng). Giá trị `-` khiến `@Scheduled` **tắt** job.

Vài ví dụ trong tài liệu gốc sai với Spring (có field năm, hoặc 7 field), xem phần gấp bên dưới.

::::deep[20 biểu thức đã kiểm chứng và các biểu thức sai trong tài liệu gốc]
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
Vài ví dụ trong tài liệu gốc **không chạy được với Spring**:

- `0 0 0 1 * ? 2024` và `0 0 0 1 1 ? 2024` có field năm (cú pháp Quartz): Spring báo "Cron expression must consist of 6 fields". Cần giới hạn theo năm thì kiểm tra năm trong code.
- `0 0 0 1-5 * * ?` có 7 field, sai với cả Spring lẫn Quartz. Đúng là `0 0 0 1-5 * ?` (Spring viết được `0 0 0 1-5 * *`).
- `0 0 0 10W * *` chạy được với Spring nhưng **không hợp lệ với Quartz**, vì Quartz bắt buộc field thứ là `?` khi đã đặt ngày-trong-tháng.
- Ví dụ dùng số cho thứ (`2#2`, `1#3`, `6#3`, `5L`) chỉ đúng nghĩa với Spring; sang Quartz sẽ lệch một ngày.
:::
::::

## 4. `@Scheduled` trong Spring Boot

**Ý chính:** bật `@EnableScheduling`, rồi đặt `@Scheduled` lên một method `void`, không tham số, nằm trong bean. Chọn lịch bằng `fixedRate`, `fixedDelay` hoặc `cron`.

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

`initialDelay` chờ trước lần chạy đầu; `zone` đặt múi giờ tính cron (mặc định là múi giờ server).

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
Tài liệu gốc nói `fixedRate` chạy lại "**không quan tâm** lần trước đã xong chưa". Với scheduler mặc định thì **sai**:

- Spring Boot mặc định dùng `ThreadPoolTaskScheduler` (dựa trên `ScheduledThreadPoolExecutor`). Các lần chạy của **cùng một** task fixed-rate **không bao giờ song song**: lần trước chạy lâu hơn chu kỳ thì lần sau chỉ bắt đầu trễ, ngay khi lần trước xong.
- Với `cron`, Spring tính mốc kế tiếp **sau khi lần hiện tại kết thúc**, nên các mốc lỡ trong lúc job chạy bị **bỏ qua**, không chạy bù.

Overlap chỉ xảy ra khi bạn chủ động gây ra:

- Method có thêm `@Async`: scheduler đẩy việc sang executor khác rồi coi như "xong".
- Bật virtual thread (`spring.threads.virtual.enabled=true`, Boot 3.2+): Boot chuyển sang `SimpleAsyncTaskScheduler`, mỗi lần chạy fixed-rate hoặc cron sang **một thread mới**, nên **có thể chồng nhau**. Riêng `fixedDelay` vẫn tuần tự.
:::

## 5. Các bẫy của `@Scheduled`

**Ý chính:** `@Scheduled` đơn giản nhưng không lưu trạng thái và không biết về cluster. Cần tự lo thread pool, giám sát lỗi, chạy bù, chạy trùng trên nhiều pod, idempotency và timezone.

### Chỉ có một thread

:::pitfall[Mọi job `@Scheduled` dùng chung một thread theo mặc định]{level=mid}
Mặc định `spring.task.scheduling.pool.size=1`: **mọi** job `@Scheduled` dùng chung **một** thread. Job dọn dữ liệu chạy 40 phút làm job hết hạn OTP mỗi phút đứng chờ 40 phút.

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

Job nặng nên đẩy việc sang executor riêng có giới hạn; scheduler chỉ "bấm giờ".
:::

### Exception không làm job dừng, nhưng cũng dễ bị bỏ qua

:::pitfall[Exception trong `@Scheduled` bị log rồi nuốt, job lỗi âm thầm]{level=mid}
Với task lặp lại, `ErrorHandler` mặc định **log rồi nuốt** exception; lần sau vẫn chạy. Thiếu metric/alert thì job có thể lỗi âm thầm hàng tuần. Hãy bắt lỗi ở biên job, log có ngữ cảnh, đẩy metric (Micrometer: Spring 6.1+ tự tạo observation cho `@Scheduled`).
:::

### Không chạy bù

App đang deploy hoặc đang chết đúng 00:00 thì lần chạy đó **mất**. Job mỗi phút thì không sao; job **mỗi năm một lần** (như bài tập ở [phần 2](/posts/xoa-du-lieu-cu-an-toan#bài-tập)) thì phải đợi thêm một năm. Thiết kế "chạy thường xuyên + điều kiện dựa trên dữ liệu" giúp job tự lành (xem [phần 2](/posts/xoa-du-lieu-cu-an-toan)).

### Chạy trên nhiều instance

:::pitfall[`@Scheduled` chạy trên mọi instance, deploy 3 pod là chạy 3 lần]{level=senior}
`@Scheduled` không biết gì về cluster. 3 pod thì job chạy **3 lần** cùng lúc: email gửi 3 lần, đối soát ghi trùng, lệnh xoá tranh lock với nhau. Cần lock phân tán (ShedLock) hoặc scheduler biết về cluster, và job vẫn phải idempotent.
:::

**ShedLock** là thư viện dùng một dòng trong DB (hoặc Redis, ZooKeeper) làm khoá: pod nào cập nhật được dòng đó thì chạy job, các pod khác bỏ qua lần này.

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

- `lockAtMostFor`: lock tự hết hạn sau thời gian này nếu pod chết giữa chừng. Phải **dài hơn** thời gian chạy thật, nếu không pod khác sẽ chạy song song.
- `lockAtLeastFor`: giữ lock tối thiểu bấy nhiêu, để job chạy quá nhanh không bị pod khác (đồng hồ lệch vài giây) chạy lại cùng mốc.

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
| Cách | Ý tưởng | Đánh đổi |
| --- | --- | --- |
| **ShedLock** | Lock qua DB/Redis/ZooKeeper; instance nào giành được thì chạy | Đơn giản, đủ cho đa số. Chỉ đảm bảo "không chạy đồng thời", không phải scheduler phân tán thật (không chạy bù, không phân việc) |
| Quartz cluster (JDBC JobStore) | Scheduler phân tán thật, lưu trạng thái trigger trong DB | Có misfire policy (chạy bù), nhưng nặng và nhiều bảng |
| Tách worker riêng / chỉ bật trên 1 instance | Bật job qua property ở một deployment | Single point of failure |
| Kubernetes CronJob | Hạ tầng chạy một container theo lịch | Tách hẳn khỏi app; có `concurrencyPolicy: Forbid`, `startingDeadlineSeconds`, `timeZone` |
| Scheduler bên ngoài (Airflow, Temporal, JobRunr, db-scheduler) | Workflow/queue có trạng thái | Mạnh nhất, nhưng thêm một hệ thống phải vận hành |
:::

ShedLock chỉ lo "một pod chạy job". Cần chia nghìn việc nhỏ cho nhiều worker, retry từng việc, hay một sự kiện cho nhiều consumer thì dùng queue: bảng job với `FOR UPDATE SKIP LOCKED` hoặc message broker. Bài [Message broker và cách chọn broker](/posts/message-broker-va-cach-chon) so sánh hai hướng và có bản đầy đủ của queue dạng bảng (lease, job dọn dẹp, dead letter). Cách Quartz cluster giành trigger qua khoá dòng, xử lý misfire và chia job lớn thành chunk có ở bài [lập lịch job phân tán với Quartz cluster](/posts/lap-lich-job-phan-tan-quartz-cluster).

### Idempotency

**Idempotent**: chạy hai lần cho cùng kết quả như một lần. Lock không triệt tiêu chạy trùng (lock hết hạn, retry, chạy tay), nên job vẫn cần tính chất này:

- Xoá theo **điều kiện** (`status = 'INACTIVE' AND updated_at < cutoff`), không theo "danh sách id tính sẵn từ hôm qua".
- Ghi kết quả theo khoá tự nhiên (`report_date`) với UNIQUE constraint hoặc upsert.
- Gửi thông báo thì lưu bản ghi "đã gửi" với khoá (user, loại, ngày) để lần sau bỏ qua.

::::deep[Ví dụ đầy đủ: job trả ghế hết hạn chạy trên 4 pod]
Bài tập 2 của bài [Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi). Job trả ghế hết hạn chạy mỗi phút trên 4 pod, theo lô 1.000 dòng với `FOR UPDATE SKIP LOCKED` nên các pod chia việc thay vì chặn nhau. Điều kiện `status = 'HELD'` được kiểm tra lại sau khi khoá nên không ghế nào bị trả hai lần.
::::

### Timezone và giờ mùa hè

Cron tính theo `zone`, mặc định là múi giờ của JVM (container thường để UTC). `0 0 0 1 6 *` trên server UTC chạy lúc **7 giờ sáng** giờ Việt Nam. Luôn khai báo `zone = "Asia/Ho_Chi_Minh"` (hoặc `"UTC"`), đừng dựa vào JVM.

:::pitfall[Giờ mùa hè (DST) làm cron job bị bỏ qua hoặc chạy hai lần]{level=senior}
Mình đã thử cron Spring `0 30 2 * * *` với `zone = "Europe/Berlin"` (có **DST**, giờ mùa hè):

- Ngày sang giờ mùa hè (2:00 nhảy lên 3:00): 02:30 không tồn tại, Spring **bỏ qua** ngày đó.
- Ngày về giờ chuẩn (3:00 lùi về 2:00): 02:30 có hai lần, Spring trả **cả hai** mốc, job **chạy hai lần**.

`Asia/Ho_Chi_Minh` không có DST. Nếu phục vụ nhiều nước, tránh lịch trong khoảng 01:00–03:00 giờ địa phương, hoặc dùng UTC, và giữ job idempotent.
:::

Vì sao JVM, OS và container có thể mang ba timezone khác nhau, và DST làm một ngày dài 23 hoặc 25 giờ: bài [Ngày giờ trong backend](/posts/datetime-timezone-cho-backend).

### Test được

- Không đợi tới giờ: tách logic ra service rồi test như thường.
- Inject `Clock` thay vì gọi `LocalDateTime.now()`, để test được điều kiện "quá 6 tháng".
- Unit test chính biểu thức cron:

```java
@Test
void purgeRunsAtMidnightOnJuneFirst() {
    CronExpression cron = CronExpression.parse("0 0 0 1 6 *");
    LocalDateTime next = cron.next(LocalDateTime.of(2026, 6, 1, 0, 0, 1));
    assertThat(next).isEqualTo(LocalDateTime.of(2027, 6, 1, 0, 0));
}
```

## Ghi nhớ

- Viết được cùng một lịch cho Unix, Spring và Quartz, và giải thích vì sao `5L` lệch một ngày giữa Spring và Quartz.
- Giải thích được khi nào `fixedRate` có thể chạy chồng và khi nào không.
- Liệt kê được bốn bẫy mặc định của `@Scheduled`: một thread, exception bị nuốt, không chạy bù, chạy trên mọi instance.
- Biết chọn `lockAtMostFor` của ShedLock và vì sao job vẫn phải idempotent dù đã có lock.
- Biết DST làm job lúc 02:30 bị bỏ qua hay chạy hai lần, và cách tránh.

## Câu hỏi phỏng vấn

### Junior

:::interview[Cron job là gì, cho vài ví dụ dùng trong backend?]{level=junior}
**Tác vụ chạy theo lịch định kỳ hoặc vào thời điểm xác định.**

Ví dụ: dọn dữ liệu cũ, gửi email tổng kết, đối soát thanh toán cuối ngày, làm mới cache, hết hạn đơn hàng chưa thanh toán.
:::

:::interview[Biểu thức cron trong Spring có mấy field?]{level=junior}
**Sáu: giây, phút, giờ, ngày trong tháng, tháng, thứ trong tuần.**

Không có field năm (khác Quartz), và có thêm giây so với crontab Unix 5 field.
:::

:::interview[`fixedRate` và `fixedDelay` khác nhau thế nào?]{level=junior}
**`fixedRate` đo giữa các lần bắt đầu; `fixedDelay` đo từ lúc lần trước kết thúc tới lúc lần sau bắt đầu.**

Với scheduler mặc định, cả hai đều không chạy chồng; fixed-rate bị trễ thì chạy ngay sau khi lần trước xong.
:::

:::interview[`0 0/15 9-17 * * MON-FRI` nghĩa là gì?]{level=junior}
**Mỗi 15 phút (phút 0, 15, 30, 45) trong khung 9:00 tới 17:45, từ thứ Hai tới thứ Sáu.**
:::

### Mid

:::interview[Tại sao một job chậm có thể làm các job khác bị trễ?]{level=mid}
**Vì scheduler mặc định của Spring Boot chỉ có một thread, mọi `@Scheduled` dùng chung.**

Tăng `spring.task.scheduling.pool.size`, hoặc để job nặng tự đẩy việc sang executor riêng.
:::

:::interview[Day-of-week `1` là thứ mấy?]{level=mid}
**Tuỳ hệ thống: Spring và Unix là thứ Hai, Quartz là Chủ nhật.**

Vì vậy nên dùng tên (`MON`) thay vì số.
:::

:::interview[Exception trong method `@Scheduled` thì sao?]{level=mid}
**Với task lặp lại, ErrorHandler mặc định log rồi nuốt exception, lần chạy sau vẫn diễn ra.**

Cần log/metric/alert riêng, nếu không job có thể lỗi âm thầm rất lâu.
:::

:::interview[App chết đúng lúc job đáng lẽ phải chạy, Spring có chạy bù không?]{level=mid}
**Không. `@Scheduled` không lưu trạng thái, mốc bị lỡ là mất.**

Cần chạy bù thì dùng Quartz (misfire policy), hoặc thiết kế job chạy thường xuyên với điều kiện dựa trên dữ liệu để tự bắt kịp.
:::

### Senior

:::interview[Deploy 3 instance thì job `@Scheduled` chạy mấy lần? Xử lý thế nào?]{level=senior}
**Ba lần, mỗi instance một lần. Dùng lock phân tán và vẫn giữ job idempotent.**

ShedLock trên DB/Redis để chỉ một instance chạy; hoặc Quartz cluster, Kubernetes CronJob với `concurrencyPolicy: Forbid`, hay worker riêng. Dù có lock, job vẫn phải idempotent vì lock có thể hết hạn hoặc job được chạy tay.
:::

:::interview[Cấu hình `lockAtMostFor` của ShedLock thế nào cho đúng?]{level=senior}
**Dài hơn thời gian chạy dài nhất có thể của job, nhưng không quá dài.**

Ngắn quá thì lock hết hạn giữa chừng và instance khác chạy song song. Dài quá thì khi pod chết, job bị chặn tới khi lock hết hạn. Kết hợp với giới hạn thời gian chạy trong chính job.
:::

:::interview[Timezone và DST ảnh hưởng tới cron job thế nào?]{level=senior}
**Cron tính theo `zone`, mặc định là múi giờ JVM (thường UTC trong container), nên phải đặt rõ.**

Ở múi giờ có DST, mốc rơi vào giờ bị nhảy qua sẽ không chạy, mốc rơi vào giờ lặp lại có thể chạy hai lần. Tránh khung giờ chuyển đổi, dùng UTC, và giữ job idempotent.
:::

:::interview[Khi nào bạn bỏ `@Scheduled` để dùng thứ khác?]{level=senior}
**Khi cần thứ `@Scheduled` không có: chạy bù, lịch đổi lúc runtime, lịch sử từng lần chạy, retry có kiểm soát, phân việc cho nhiều worker, hoặc workflow nhiều bước.**

Khi đó cân nhắc Quartz cluster, db-scheduler/JobRunr, Kubernetes CronJob, hoặc Temporal/Airflow.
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
