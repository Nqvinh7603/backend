---
title: "Những bẫy thường gặp với @Scheduled: job chậm làm trễ job khác, exception, chạy bù và timezone?"
level: mid
access: pro
order: 620
subtopic: jobs-ops
tags: [scheduling, thread-pool, timezone]
posts: [cron-job]
related: [spring-scheduled-cron-fixedrate-fixeddelay, distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting]
---

## Trả lời ngắn

Mặc định scheduler của Spring Boot chỉ có **1 thread**: một job chậm chặn mọi job khác. Exception trong `@Scheduled` được **log rồi bỏ qua**, lần sau vẫn chạy, nên lỗi lặp lại âm thầm. Spring **không chạy bù** lần bị lỡ khi app chết hay đang deploy. Cron không đặt `zone` thì theo timezone của JVM, và **giờ mùa hè (DST)** có thể làm job bị bỏ qua hoặc chạy hai lần.

## 1. Job chậm làm trễ job khác, sửa sao?

- Tăng pool: `spring.task.scheduling.pool.size=5`.
- Hoặc để job nặng đẩy việc sang executor riêng (`@Async`, `TaskExecutor`); thread scheduler chỉ khởi động.
- Với `spring.threads.virtual.enabled=true` (Java 21+), Boot dùng scheduler tạo **virtual thread** cho mỗi lần chạy.

## 2. Exception thì xử lý thế nào?

Đừng để job chết âm thầm:

- try/catch có log và tăng **metric lỗi**;
- hoặc cấu hình `ErrorHandler` cho scheduler;
- theo dõi `duration` và `last_success` của từng job.

## 3. Lỡ một lần chạy thì sao?

`@Scheduled` chỉ nằm trong bộ nhớ, lỡ là mất. Job quan trọng (đối soát cuối ngày) nên **dựa trên trạng thái** thay vì thời điểm:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();         // lưu trong DB
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // lỡ một đêm thì đêm sau tự bù
```

## 4. Timezone và DST gây gì?

Ở vùng có DST, `0 30 2 * * *` **không chạy** ngày đổi giờ tiến (2:30 không tồn tại) hoặc **chạy hai lần** khi lùi giờ. Việt Nam không có DST, nhưng hệ thống phục vụ khách nước ngoài thì có.

- Đặt `zone` tường minh.
- Tránh lịch trong khung 1–3 giờ sáng ở vùng có DST.
- Làm job **idempotent** (chạy lại không sai).

## Tóm tắt

- Mặc định 1 thread: job chậm chặn job khác.
- Exception bị nuốt: thêm log, metric, `ErrorHandler`.
- Không chạy bù: thiết kế job dựa trên trạng thái.
- Đặt `zone`, cẩn thận DST, job idempotent.

## Câu hỏi nối tiếp

- **Hai job khác nhau có chạy song song không?** Chỉ khi pool lớn hơn 1.
- **Job dài bị kill giữa chừng?** Cần checkpoint để chạy tiếp được.
- **Khi nào bỏ `@Scheduled`?** Cần lịch động do người dùng tạo, chạy bù, lịch sử chạy, retry, nhiều node có cân bằng: Quartz (JDBC job store, cluster), JobRunr, db-scheduler, hoặc Kubernetes CronJob cho batch độc lập.
- **Bẫy:** "Mỗi `@Scheduled` có thread riêng." Mặc định tất cả chung một thread.
