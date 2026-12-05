---
title: "Cron job: biểu thức cron và @Scheduled trong Spring Boot"
description: "Cú pháp cron của Unix, Spring và Quartz khác nhau ra sao, fixedRate vs fixedDelay, các bẫy của @Scheduled: một thread, exception bị nuốt, không chạy bù, nhiều instance với ShedLock, timezone và DST."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, idempotency]
---

> Cụm bài **Cron job**: **1. Biểu thức cron và @Scheduled** · [2. Xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan)

:::summary
```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as Bảng shedlock
  A->>L: UPDATE ... WHERE lock_until đã qua
  L-->>A: 1 dòng: có lock, chạy job
  B->>L: UPDATE tương tự
  L-->>B: 0 dòng: bỏ qua
```

- Ba phương ngữ cron: Unix 5 field, Spring 6 (có giây, **không có năm**), Quartz 6-7 với **1 = Chủ nhật**.
- `fixedRate` đo giữa các lần bắt đầu, `fixedDelay` từ lúc lần trước kết thúc; mặc định cả hai **không chạy chồng**.
- Mặc định mọi `@Scheduled` dùng chung **một thread**; exception bị log rồi nuốt; mốc bị lỡ thì **mất**, không chạy bù.
- 3 pod thì job chạy 3 lần: dùng ShedLock (hoặc Kubernetes CronJob) và vẫn giữ job **idempotent**.
- Luôn đặt `zone`; với DST, job 02:30 có thể bị bỏ qua hoặc chạy hai lần.

**Đọc tiếp nếu:** bạn sắp viết job dọn dữ liệu, gửi email hay đối soát định kỳ trong Spring Boot chạy nhiều pod.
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

## 1. Vấn đề

Job gửi email tổng kết `@Scheduled(cron = "0 0 7 * * *")` chạy ổn trên máy dev. Lên production 3 pod, khách nhận email **ba lần**, lúc 14:00 thay vì 7:00 vì container chạy UTC. Cùng tuần, job dọn dữ liệu chạy 40 phút làm job hết hạn OTP mỗi phút đứng chờ 40 phút.

## 2. Ý chính

**Cron job** là tác vụ chạy định kỳ hoặc vào thời điểm xác định. `@Scheduled` không lưu trạng thái và không biết về cluster: thread, lỗi, chạy trùng và timezone là việc của bạn.

| | Unix crontab / Kubernetes CronJob | Spring | Quartz |
| --- | --- | --- | --- |
| Số field | 5 | 6, thêm giây ở đầu | 6 hoặc 7, năm ở cuối |
| Thứ dạng số | 0-7 (0, 7 = CN) | 0-7, 1 = MON | **1-7, 1 = CN** |
| Ngày + thứ cùng đặt | OR | AND | không cho phép |

Dùng **tên** thứ (`MON`, `FRI`): `5L` ở Spring là thứ Sáu cuối tháng, ở Quartz là thứ **Năm**. Ví dụ Spring: `0 0/5 * * * *` là mỗi 5 phút.

### 2.1 Chống chạy trùng trên nhiều pod bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **ShedLock** | đa số job: một pod chạy, pod khác bỏ qua | cần chạy bù hay chia việc cho nhiều worker |
| Kubernetes CronJob, `concurrencyPolicy: Forbid` | chạy trên Kubernetes, muốn tách khỏi app | không chạy trên Kubernetes |
| Quartz cluster | cần misfire policy, scheduler phân tán thật | job đơn giản: quá nặng |
| Queue (Kafka, bảng job) | chia nhiều việc nhỏ, retry từng việc | một việc duy nhất mỗi ngày |

Lock vẫn có thể hết hạn, vẫn có retry và chạy tay, nên job phải **idempotent**: xoá theo điều kiện (`updated_at < cutoff`), ghi kết quả theo khoá tự nhiên có UNIQUE, lưu bản ghi "đã gửi".

## 3. Trong Java

```java
@Component
class ReportJobs {
    @Scheduled(cron = "0 0 7 * * *", zone = "Asia/Ho_Chi_Minh")   // không đặt zone: 7h UTC = 14h VN
    @SchedulerLock(name = "dailySummary", lockAtMostFor = "PT30M", lockAtLeastFor = "PT1M")
    void dailySummary() {
        try {
            summaries.sendForDate(LocalDate.now(clock));   // bỏ qua user đã có bản ghi "đã gửi"
        } catch (Exception e) {
            log.error("dailySummary failed", e);           // mặc định Spring log rồi nuốt
            meter.counter("job.failed", "job", "dailySummary").increment();
        }
    }
}
// application.yml
// spring.task.scheduling.pool.size: 4      (mặc định 1 thread cho mọi job)
```

`lockAtMostFor` phải **dài hơn** thời gian chạy thật, không thì pod khác chạy song song. Ngôn ngữ khác: Go thường dùng `robfig/cron` kèm lock ở DB; Node.js có `node-cron`, cùng bẫy nhiều instance.

::::deep[fixedRate, fixedDelay, chạy bù và giờ mùa hè]
- `fixedRate = 60_000`: mỗi 60 s tính từ lúc **bắt đầu** lần trước. `fixedDelay`: 60 s sau khi lần trước **kết thúc**.
- Với scheduler mặc định, `fixedRate` chạy trễ chứ không chồng; `cron` bỏ qua mốc lỡ. Thêm `@Async` hoặc bật virtual thread (`spring.threads.virtual.enabled=true`) thì `fixedRate` và `cron` **có thể chồng**.
- Không chạy bù: app đang deploy đúng 00:00 thì lần đó mất. Chữa: chạy thường xuyên (mỗi giờ) với điều kiện dựa trên dữ liệu ("chưa có báo cáo ngày hôm qua").
- DST: ở múi giờ có giờ mùa hè, 02:30 có ngày không tồn tại và có ngày xuất hiện hai lần. Đặt job ngoài khoảng 01:00–03:00, hoặc chạy theo UTC.
- Job nặng nên đẩy sang executor riêng có giới hạn; scheduler chỉ "bấm giờ". Đặt `-` làm biểu thức để tắt job qua cấu hình.
::::

## 4. Làm việc với AI

**Giao cho AI:** dịch lịch nghiệp vụ sang biểu thức cron đúng phương ngữ, sinh test in 10 lần chạy kế tiếp bằng `CronExpression.next()`, cấu hình ShedLock.

**Tự kiểm trong code AI viết:**

- [ ] Biểu thức đúng phương ngữ (Spring 6 field), dùng tên thứ thay vì số.
- [ ] Mọi `cron` có `zone`.
- [ ] Chạy nhiều instance thì có ShedLock hoặc tương đương; `lockAtMostFor` dài hơn thời gian chạy thật.
- [ ] Job idempotent: chạy hai lần cùng một mốc không gửi trùng, không ghi trùng.
- [ ] Có metric hoặc alert khi job lỗi hay không chạy (thời điểm thành công cuối).

## 5. Bài tập

### Bài 1: Duyệt job đối soát AI viết

AI viết job dưới, ghi "chạy 1h sáng mỗi ngày, an toàn khi scale". Service chạy 4 pod, container UTC. Tìm lỗi và sửa.

```java
@Scheduled(cron = "0 1 * * *")
void reconcile() {
    List<Long> ids = payments.findUnreconciledIdsOfYesterday();
    for (Long id : ids) ledger.insert(new Entry(id, LocalDate.now().minusDays(1)));
}
```

::::deep[Lời giải Bài 1]
- **Sai phương ngữ**: 5 field là Unix; Spring cần 6, nên app không khởi động. Đúng: `0 0 1 * * *`.
- **Không `zone`**: 1h UTC là 8h sáng Việt Nam; "hôm qua" cũng tính theo UTC.
- **4 pod chạy 4 lần**: mỗi giao dịch vào sổ 4 lần. Thêm ShedLock.
- **Không idempotent**: thêm UNIQUE `(payment_id)` trên `ledger` và upsert, để retry hay chạy tay không ghi trùng.
- Thêm: inject `Clock` thay `LocalDate.now()`; mốc lỡ khi deploy thì mất, nên kiểm "đã đối soát ngày X chưa" ở lần chạy sau.
::::

### Bài 2: Chọn cách chạy job trên Kubernetes

Job xuất báo cáo chạy 2 tiếng mỗi đêm, tốn 3 GB RAM. Service web chạy 6 pod, mỗi pod 1 GB. AI đề xuất `@Scheduled` + ShedLock trong service web. Chọn giữa đề xuất đó và Kubernetes CronJob, nêu lý do.

::::deep[Lời giải Bài 2]
Chọn **Kubernetes CronJob**: job cần 3 GB, pod web chỉ có 1 GB, chạy trong pod web là OOMKilled hoặc làm chậm request thật. CronJob có tài nguyên riêng, `concurrencyPolicy: Forbid` chống chạy trùng, `backoffLimit` để retry, và không bị mất khi deploy service web.

Giữ `@Scheduled` + ShedLock cho job nhẹ, vài giây tới vài phút, dùng chung code và cấu hình của service.
::::

## Tóm tắt

- Unix 5 field, Spring 6, Quartz 6-7 với 1 = CN; dùng tên thứ.
- Mặc định một thread cho mọi job; exception bị nuốt; mốc lỡ không chạy bù.
- Nhiều pod thì job chạy nhiều lần: ShedLock hoặc Kubernetes CronJob.
- Job phải idempotent, kể cả khi đã có lock.
- Luôn đặt `zone`; tránh khoảng giờ DST.

Đọc thêm: [Xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan).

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
