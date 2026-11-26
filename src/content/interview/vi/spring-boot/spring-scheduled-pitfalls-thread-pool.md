---
title: "Những bẫy thường gặp với @Scheduled: job chậm làm trễ job khác, exception, chạy bù và timezone?"
level: mid
access: pro
order: 240
tags: [scheduling, thread-pool, timezone]
posts: [cron-job]
related: [spring-scheduled-cron-fixedrate-fixeddelay, distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting]
---

## Trả lời ngắn

Mặc định Spring Boot dùng một scheduler với pool **1 thread**, nên một job chậm chặn mọi job khác. Exception trong method `@Scheduled` được log rồi bỏ qua, lịch kế tiếp vẫn chạy, nên lỗi dễ bị lặng lẽ lặp lại. Spring không chạy bù lần bị lỡ khi app chết hay đang deploy. Cron chạy theo timezone của JVM nếu không đặt `zone`, và giờ mùa hè (DST) có thể làm job bị bỏ qua hoặc chạy hai lần.

## Giải thích sâu

**Thread pool:** tăng `spring.task.scheduling.pool.size=5`, hoặc để job nặng đẩy việc sang executor riêng (`@Async` hoặc `TaskExecutor`) để thread scheduler chỉ khởi động. Với Java 21 và `spring.threads.virtual.enabled=true`, Boot dùng scheduler tạo virtual thread cho mỗi lần chạy.

**Exception:** bọc logic bằng try/catch có log, tăng metric lỗi, hoặc cấu hình `ErrorHandler` cho scheduler. Không để job chết âm thầm.

**Chạy bù:** `@Scheduled` chỉ nằm trong bộ nhớ. Nếu job nghiệp vụ quan trọng (đối soát cuối ngày) phải chạy đúng một lần cho mỗi kỳ, thiết kế job **dựa trên trạng thái** thay vì dựa vào thời điểm: lưu `last_processed_date` trong DB, mỗi lần chạy xử lý mọi kỳ còn thiếu. Như vậy bị lỡ một lần thì lần sau tự bù.

**Timezone và DST:** ở vùng có DST, `0 30 2 * * *` có thể không chạy vào ngày đổi giờ sang (2:30 không tồn tại) hoặc chạy hai lần khi lùi giờ. Việt Nam không có DST, nhưng hệ thống phục vụ khách nước ngoài thì có. Đặt `zone` tường minh, tránh lịch trong khung 1–3 giờ sáng ở vùng có DST, và làm job idempotent.

**Khi nào bỏ `@Scheduled`:** cần lịch động do người dùng tạo, chạy bù, lịch sử chạy, retry, phân tán nhiều node có cân bằng tải: dùng Quartz (JDBC job store, cluster), JobRunr, db-scheduler, hoặc Kubernetes CronJob cho batch độc lập.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: hai job khác nhau có chạy song song không? Chỉ khi pool lớn hơn 1.
- Ý ghi điểm: luôn đo `duration` và `last_success` của từng job bằng metric.
- Job dài cần checkpoint để bị kill giữa chừng vẫn tiếp tục được.
- **Hiểu lầm thường gặp:** "mỗi `@Scheduled` có thread riêng". Mặc định tất cả chung một thread.
