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

Scheduler mặc định chỉ có **1 thread**: một job chậm chặn mọi job khác. Exception bị **log rồi bỏ qua**, lần bị lỡ **không chạy bù**, thiếu `zone` thì dính đổi giờ.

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

## 1. Job chậm làm trễ job khác, sửa sao?

Giống một nhân viên làm mọi việc: đang làm báo cáo 5 phút thì việc 1 phút phải chờ.

- Tăng pool: `spring.task.scheduling.pool.size=5`.
- Hoặc job nặng đẩy việc sang executor riêng (`@Async`).
- Bật `spring.threads.virtual.enabled=true`: mỗi lần chạy `cron`, `fixedRate` dùng một virtual thread, nên một job có thể **chạy chồng** chính nó. Riêng `fixedDelay` **vẫn chung một thread**, và `pool.size` hết tác dụng.

## 2. Lỡ một lần chạy thì sao?

`@Scheduled` chỉ nằm trong bộ nhớ, lỡ là mất. Job quan trọng nên **dựa trên trạng thái** lưu trong DB:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // lỡ một đêm thì đêm sau tự bù
```

## 3. Exception và đổi giờ gây gì?

- **Exception** bị nuốt: thêm log, metric lỗi, theo dõi lần chạy thành công cuối.
- **Đổi giờ mùa hè** (khách nước ngoài): job 2:30 sáng có thể không chạy hoặc chạy hai lần; đặt `zone`, giữ job **idempotent**.

## Câu hỏi nối tiếp

- **Chạy nhiều instance thì sao?** Mỗi instance chạy một lần; cần ShedLock hoặc Quartz cluster.
- **Khi nào bỏ `@Scheduled`?** Cần lịch động, chạy bù, lịch sử chạy: dùng Quartz, JobRunr.
- **Bẫy:** "Mỗi `@Scheduled` có thread riêng." Mặc định tất cả chung một thread.
