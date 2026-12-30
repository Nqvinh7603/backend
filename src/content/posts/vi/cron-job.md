---
title: "Cron job: biểu thức cron và @Scheduled trong Spring Boot"
description: "Email tổng kết hẹn 7 giờ sáng, khách nhận ba lần lúc 2 giờ chiều. Gỡ từng lỗi một để hiểu biểu thức cron của Spring, múi giờ, chạy nhiều pod với ShedLock, và vì sao một job chậm làm các job khác đứng chờ."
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
`@Scheduled` chỉ biết bấm giờ. Nó không biết khách ở múi giờ nào, không biết còn pod khác đang chạy cùng job, và lỡ mất một lần chạy thì cũng không nhắc. Đặt `zone`, thêm khoá khi có nhiều pod, và viết job sao cho chạy hai lần vẫn ra một kết quả.
:::

::::sheet
### Cron job là gì
**Cron job** là tác vụ tự chạy định kỳ hoặc vào một thời điểm đã hẹn. Tên này lấy từ daemon `cron` của Unix.

- Xoá hẳn các dòng `INACTIVE` đã quá X tháng
- Gửi báo cáo lúc 7 giờ sáng thứ Hai đến thứ Sáu
- Xoá refresh token hết hạn mỗi đêm

### Biểu thức cron của Unix, Spring và Quartz
Ba hệ thống này có cú pháp cron khác nhau. Nên viết tên thứ (`MON`, `FRI`) thay cho số.

| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Số ô | 5 | 6, có giây | 6–7, có giây |
| Thứ dạng số | 0–7, 1 = thứ Hai | 0–7, 1 = thứ Hai | 1–7, 1 = Chủ nhật |
| Đặt cả ngày và thứ | Khớp một trong hai | Khớp cả hai | Không cho |

### Lên lịch bằng @Scheduled trong Spring Boot
Bạn bật `@EnableScheduling` rồi đặt `@Scheduled` lên method `void` không tham số. `fixedRate` tính từ lúc lần trước bắt đầu, `fixedDelay` từ lúc kết thúc.

```java
@Scheduled(fixedRate = 60_000)
void refreshRates() { ... }

@Scheduled(cron = "0 0 7 * * MON-FRI",
           zone = "Asia/Ho_Chi_Minh")
void sendDailySummary() { ... }
```

### ShedLock chống chạy trùng trên nhiều pod
Mỗi pod tự chạy `@Scheduled`, nên 3 pod chạy job 3 lần. **ShedLock** dùng một dòng trong database làm khoá, pod lấy được khoá mới chạy.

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

### Giới hạn mặc định của @Scheduled
`@Scheduled` không lưu lịch sử chạy, nên bạn phải tự theo dõi lỗi.

- Mọi job dùng chung một thread, cần tăng `pool.size`
- Spring chỉ ghi log khi job lỗi, cần thêm metric và cảnh báo
- Lần chạy bị lỡ không được chạy bù
- Ngày đổi giờ mùa hè, job 02:30 có thể sót hoặc chạy hai lần

### Ghi nhớ
- `5L` là thứ Sáu cuối tháng ở Spring, thứ Năm ở Quartz.
- Luôn đặt `zone`, không dựa vào múi giờ của JVM.
- `lockAtMostFor` phải dài hơn lần chạy lâu nhất.
- Job dọn dữ liệu nên xoá theo điều kiện để chạy lại vẫn đúng.
### Điểm phỏng vấn
- `fixedRate` khác `fixedDelay` thế nào? → `fixedRate` tính từ lúc lần trước bắt đầu, `fixedDelay` từ lúc kết thúc.
- Làm sao tránh chạy trùng trên nhiều pod? → Dùng ShedLock, Quartz cluster hoặc Kubernetes CronJob.
- Có khoá rồi thì job cần idempotent không? → Có, vì khoá có thể hết hạn.
### Lỗi thường gặp
- Kiểm biểu thức 6 ô của Spring bằng crontab.guru, vốn chỉ hiểu 5 ô.
- Để job nặng chiếm thread duy nhất, các job khác phải chờ.
- Bật virtual thread mà không biết job `fixedRate` có thể chạy chồng.
::::

Bạn viết job gửi email tổng kết ngày với `@Scheduled(cron = "0 0 7 * * *")`, trên máy mình 7 giờ sáng email tới đều. Lên production với 3 pod, khách nhận ba email giống nhau vào 2 giờ chiều. Job chạy sai múi giờ và chạy một lần trên mỗi pod, cả hai lỗi đều không hiện ra trên máy dev.

## Đặt múi giờ và viết biểu thức cron trong Spring

**Ghi `zone` cho mọi job và viết tên thứ bằng chữ, vì múi giờ và số thứ thay đổi tuỳ nơi chạy.**

Container chạy giờ UTC, 7 giờ UTC là 14 giờ ở Việt Nam. Thêm `zone = "Asia/Ho_Chi_Minh"` là xong. Server đang đúng giờ cũng nên ghi, vì sẽ có lúc ai đó đổi image.

| Chép biểu thức từ | Khác Spring ở đâu | Hậu quả |
| --- | --- | --- |
| Unix, crontab.guru | Năm ô, không có giây. Spring có sáu ô | App không khởi động, báo `Cron expression must consist of 6 fields (found 5 in "0 1 * * *")` |
| Quartz | Số 5 ở ô cuối là thứ Năm, ở Spring là thứ Sáu | Chạy sai ngày, không báo lỗi. Viết `FRI` thì tránh được |

Nơi có giờ mùa hè thì tránh đặt job từ 1 tới 3 giờ sáng. Job 2:30 giờ New York không chạy vào ngày vặn đồng hồ tới, giờ Berlin thì chạy hai lần vào ngày vặn lùi.

## Dùng ShedLock khi @Scheduled chạy trên nhiều pod

**Mỗi pod tự chạy `@Scheduled`, nên cần một khoá chung trong database, và job vẫn phải chịu được việc chạy hai lần.**

ShedLock cho các pod cùng cập nhật một dòng. Pod nào cập nhật được thì chạy job, pod khác bỏ qua.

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

`lockAtMostFor` là lúc khoá tự nhả nếu pod giữ nó bị chết. Job mỗi giờ đặt 30 phút mà hôm đó chạy 70 phút thì pod khác sẽ chạy song song. Hãy lấy lần chạy lâu nhất cộng thêm khoảng dự phòng.

Khoá có thể hết hạn, và có người sẽ chạy tay lại job. Vì vậy:

- Job gửi email: ghi bản ghi "đã gửi cho user này, ngày này" có ràng buộc UNIQUE, lần sau gặp thì bỏ qua.
- Job dọn dữ liệu: xoá theo điều kiện như `updated_at < cutoff`.

## Tăng pool.size để job chậm không chặn job khác

**Mặc định mọi `@Scheduled` dùng chung một thread, nên một job chậm làm mọi job khác phải chờ.**

Job đánh dấu OTP hết hạn chạy mỗi phút từng ngừng 40 phút, vì job dọn dữ liệu cũ chạy mất đúng 40 phút.

| Cách | Khi nào dùng |
| --- | --- |
| `spring.task.scheduling.pool.size: 4` | Đủ cho đa số app |
| Virtual thread | Mỗi lần chạy một thread, nhưng `cron` và `fixedRate` có thể chồng lên chính nó |
| `fixedDelay` | Lần sau phải chờ lần trước kết thúc |
| Kubernetes CronJob, `concurrencyPolicy: Forbid` | Job tốn RAM hoặc chạy hàng giờ, cần tài nguyên riêng và không chạy chồng |

## Phát hiện và chạy bù job @Scheduled bị lỡ

**Spring không chạy bù lần bị lỡ, nên hãy theo dõi lần thành công gần nhất thay vì chỉ theo dõi lỗi.**

| Chuyện xảy ra | Spring làm gì |
| --- | --- |
| Job ném exception | Ghi một dòng log rồi chờ lần sau |
| App đang deploy đúng 7 giờ | Mất luôn lần chạy đó |

- Lưu lần chạy thành công gần nhất, báo động khi nó quá cũ. Cách này bắt được cả job lỗi lẫn job không chạy.
- Việc không được sót thì chạy mỗi giờ: kiểm tra database, hôm qua chưa có báo cáo thì tạo.

## Bài tập

### Bài 1: Tìm lỗi trong job đối soát @Scheduled do AI viết

AI viết job dưới đây và ghi "chạy 1h sáng mỗi ngày, an toàn khi scale". Service chạy 4 pod, container UTC. Tìm lỗi và sửa.

```java
@Scheduled(cron = "0 1 * * *")
void reconcile() {
    List<Long> ids = payments.findUnreconciledIdsOfYesterday();
    for (Long id : ids) ledger.insert(new Entry(id, LocalDate.now().minusDays(1)));
}
```

::::deep[Lời giải Bài 1]
App không khởi động được, vì năm ô là cú pháp Unix. Sửa thành `0 0 1 * * *` thì nó chạy lúc 1 giờ UTC, tức 8 giờ sáng ở Việt Nam, và "hôm qua" cũng đang tính theo UTC. Thêm `zone`, và lấy ngày từ một `Clock` có múi giờ rõ ràng thay cho `LocalDate.now()`.

Bốn pod cùng chạy nên mỗi giao dịch vào sổ bốn lần. Thêm ShedLock, và thêm UNIQUE `(payment_id)` trên `ledger` rồi ghi kiểu upsert, để chạy tay lại cũng không nhân đôi.

Cuối cùng là lần chạy bị lỡ. Nếu đêm đó đang deploy thì ngày hôm trước không được đối soát. Lần chạy sau nên xem những ngày nào chưa xong rồi làm bù.
::::

### Bài 2: Chọn @Scheduled hay Kubernetes CronJob cho job nặng

Job xuất báo cáo chạy 2 tiếng mỗi đêm và cần 3 GB RAM. Service web chạy 6 pod, mỗi pod 1 GB. AI đề xuất `@Scheduled` kèm ShedLock ngay trong service web. Bạn chọn cách đó hay Kubernetes CronJob, và vì sao?

::::deep[Lời giải Bài 2]
Kubernetes CronJob. Job cần 3 GB mà pod web có 1 GB, chạy trong đó thì pod bị OOMKilled, kéo theo cả request của khách. CronJob có tài nguyên riêng, có `concurrencyPolicy: Forbid`, có `backoffLimit` để thử lại, và deploy service web giữa đêm cũng không cắt ngang nó.

`@Scheduled` kèm ShedLock vẫn hợp với job chạy vài giây tới vài phút, dùng chung code và cấu hình với service.
::::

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
