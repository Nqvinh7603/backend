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

Bạn viết một job gửi email tổng kết ngày, đặt `@Scheduled(cron = "0 0 7 * * *")`, chạy thử trên máy mình thì 7 giờ sáng email tới đều. Lên production với 3 pod, khách gọi hỏi vì sao nhận ba email giống nhau, vào lúc 2 giờ chiều.

Có hai lỗi ở đây: job chạy sai múi giờ và chạy một lần trên mỗi pod. Cả hai đều không hiện ra trên máy dev.

## Đặt múi giờ và viết biểu thức cron trong Spring

Container chạy giờ UTC. Bảy giờ UTC là 14 giờ ở Việt Nam, máy bạn thì vốn đã để giờ Việt Nam nên không thấy gì lạ. Thêm `zone = "Asia/Ho_Chi_Minh"` vào annotation là xong. Cứ ghi `zone` cho mọi job, kể cả khi server đang đúng giờ, vì một ngày nào đó sẽ có người đổi image.

Biểu thức cron cũng cần kiểm lại. Spring có sáu ô: giây, phút, giờ, ngày, tháng, thứ. Cron của Unix, cũng là thứ crontab.guru hiểu, chỉ có năm ô và không có giây. Chép một biểu thức Unix vào Spring thì app không khởi động được, báo `Cron expression must consist of 6 fields (found 5 in "0 1 * * *")`. Lỗi này dễ phát hiện. Khó phát hiện hơn là khi chép từ Quartz sang: cả hai đều nhận sáu ô, nhưng số 5 ở ô cuối là thứ Sáu trong Spring và thứ Năm trong Quartz. Viết hẳn `FRI` thì khỏi phải nhớ.

Nếu bạn phục vụ khách ở nơi có giờ mùa hè, tránh đặt job trong khoảng 1 tới 3 giờ sáng. Một job 2:30 theo giờ New York sẽ không chạy vào ngày vặn đồng hồ tới, và theo giờ Berlin thì chạy hai lần vào ngày vặn lùi.

## Dùng ShedLock khi @Scheduled chạy trên nhiều pod

`@Scheduled` nằm trong app, nên mỗi pod tự chạy job theo lịch và 3 pod gửi ba email. Cách hay dùng nhất là cho các pod cùng cập nhật một dòng trong database, pod nào cập nhật được thì chạy job, pod nào không được thì bỏ qua. ShedLock làm đúng việc này:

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

Con số cần nghĩ là `lockAtMostFor`. Đó là lúc khoá tự nhả nếu pod đang giữ nó bị chết. Với một job chạy mỗi giờ, đặt 30 phút mà hôm đó nó chạy mất 70 phút thì tới giờ kế tiếp, pod khác thấy khoá đã trống và chạy song song. Lấy thời gian của lần chạy lâu nhất từng thấy rồi cộng thêm một khoảng dự phòng.

Khoá giảm được số lần chạy trùng nhưng không loại bỏ hoàn toàn. Khoá có thể hết hạn, và sẽ có hôm ai đó chạy tay lại job vì tưởng nó hỏng. Nên mỗi email gửi xong hãy ghi một bản ghi "đã gửi cho user này, ngày này", có ràng buộc UNIQUE, và lần sau gặp thì bỏ qua. Job dọn dữ liệu thì xoá theo điều kiện, như `updated_at < cutoff`, chạy bao nhiêu lần cũng ra một kết quả.

## Tăng pool.size để job chậm không chặn job khác

Cùng tuần đó hệ thống gặp thêm một lỗi. Job đánh dấu OTP hết hạn vốn chạy mỗi phút, bỗng ngừng 40 phút. Lý do là job dọn dữ liệu cũ đang chạy, mất đúng 40 phút. Mặc định mọi `@Scheduled` trong app dùng chung một thread, nên một job chậm làm mọi job khác phải chờ.

Tăng `spring.task.scheduling.pool.size` lên 4 như trong đoạn code trên là đủ cho đa số app. Lựa chọn khác là bật virtual thread, mỗi lần chạy có thread riêng, nhưng khi đó job `cron` và `fixedRate` có thể chồng lên chính nó khi lần trước chưa xong. Muốn chắc chắn lần sau chờ lần trước thì dùng `fixedDelay`, nó chỉ bắt đầu đếm khi lần trước đã kết thúc.

Job tốn nhiều RAM hoặc chạy hàng giờ thì nên tách khỏi app web. Kubernetes có CronJob cho việc này, với tài nguyên riêng và `concurrencyPolicy: Forbid` để không chạy chồng.

## Phát hiện và chạy bù job @Scheduled bị lỡ

Job ném exception thì Spring ghi một dòng log rồi chờ lần sau. App đang deploy đúng 7 giờ thì lần chạy đó mất luôn, không có chạy bù. Cả hai trường hợp đều không ai biết cho tới lúc khách hỏi.

Vì vậy hãy lưu lại lần chạy thành công gần nhất và đặt cảnh báo khi nó cũ quá, cách này phát hiện được cả job lỗi lẫn job không chạy. Với việc không được phép sót, cho job chạy mỗi giờ và kiểm tra trong database xem hôm qua đã có báo cáo chưa, chưa có thì tạo. Lần chạy nào bị lỡ thì lần sau sẽ làm bù.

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
