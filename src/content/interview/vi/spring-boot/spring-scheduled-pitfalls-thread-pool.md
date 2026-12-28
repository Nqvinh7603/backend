---
title: "Những bẫy thường gặp với @Scheduled: job chậm làm trễ job khác, exception, chạy bù và timezone?"
level: mid
access: pro_only
order: 530
subtopic: jobs-ops
tier: extended
tags: [scheduling, thread-pool, timezone]
posts: [cron-job]
related: [spring-scheduled-cron-fixedrate-fixeddelay, distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting]
quiz:
  question: "Spring Boot với cấu hình mặc định có job A (chạy 5 phút) và job B (mỗi phút). Trong lúc A đang chạy, B thế nào?"
  options:
    - "B chạy song song trên một thread khác như bình thường"
    - "B phải chờ, vì scheduler mặc định chỉ có 1 thread"
    - "B bị huỷ vĩnh viễn và không bao giờ chạy lại"
    - "B vẫn chạy, còn A bị tạm dừng để nhường thread"
  answer: 1
  why: "`spring.task.scheduling.pool.size` mặc định là 1 nên job chậm chặn mọi job khác. Tăng pool size để các job không phải chờ nhau; bật virtual thread cũng được, trừ các job `fixedDelay` vẫn chung một thread."
  wrong:
    - "Muốn song song thì pool phải có hơn 1 thread. Mặc định `spring.task.scheduling.pool.size` là 1."
    - "B chỉ bị trễ chứ không bị huỷ: A xong, thread rảnh là B chạy lại theo lịch."
    - "Spring không tạm dừng job đang chạy. Thread duy nhất chạy A tới khi xong rồi mới nhận B."
---

## Trả lời ngắn

Scheduler mặc định chỉ có 1 thread nên một job chậm làm trễ mọi job khác. Exception chỉ được ghi log, lần bị lỡ không chạy bù, thiếu `zone` thì theo giờ máy.

```mermaid
flowchart TD
  S["Scheduler mặc định<br/>1 thread"] --> A["Job A chạy chậm"]
  A -->|"giữ thread duy nhất"| B["Job B bị trễ"]
  S -->|"pool.size = 5<br/>hoặc virtual thread"| F["Các job chạy song song"]
```

**3 ý phải nói:**

1. Mặc định 1 thread, tăng pool size.
2. Lỡ lần chạy thì không chạy bù.
3. Đặt `zone`, giữ job idempotent.

## 1. Tăng `pool.size` để job chậm không chặn job khác

Job A xuất báo cáo mất 5 phút, job B quét đơn mỗi phút. A bắt đầu lúc 9:00 thì tới 9:05 B mới có thread để chạy. Đặt `spring.task.scheduling.pool.size=5` là hai job hết chờ nhau.

Bật `spring.threads.virtual.enabled=true` cũng được, nhưng hành vi đổi theo loại lịch. Mỗi lần chạy `cron` và `fixedRate` có virtual thread riêng, nên một job chạy lâu có thể chồng lên chính nó. Các job `fixedDelay` vẫn chung một thread, và `pool.size` không còn tác dụng.

## 2. Chạy bù ngày bị lỡ bằng trạng thái trong DB

`@Scheduled` giữ lịch trong bộ nhớ. App đang deploy đúng 2 giờ sáng thì lần đó mất luôn. Job quan trọng nên hỏi DB xem đã xử lý tới ngày nào:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // lỡ một đêm thì đêm sau tự bù
```

## 3. Exception chỉ nằm trong log, cron lệch múi giờ

Job ném exception thì Spring ghi log rồi chờ lần sau, không ai được báo. Nên có metric cho lần chạy thành công gần nhất và cảnh báo khi nó quá cũ.

Server chạy UTC mà thiếu `zone` thì cron 2 giờ sáng chạy lúc 9 giờ sáng Việt Nam. Múi giờ có đổi giờ mùa hè còn có thể làm job 2:30 bị bỏ qua hoặc chạy hai lần, nên job phải idempotent.

## Câu hỏi nối tiếp

- **Chạy nhiều instance thì sao?** Mỗi instance chạy một lần; cần ShedLock hoặc Quartz cluster.
- **Khi nào bỏ `@Scheduled`?** Khi cần lịch động, chạy bù hay lịch sử chạy; dùng Quartz hoặc JobRunr.
- **Bẫy:** Nhiều người tưởng mỗi `@Scheduled` có thread riêng, nên thấy job trễ lại đi tìm lỗi trong biểu thức cron.
