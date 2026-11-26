---
title: "Chạy scheduled job trên nhiều instance thế nào: Quartz cluster, ShedLock hay Kubernetes CronJob?"
level: mid
access: pro
order: 160
tags: [scheduling, quartz, shedlock, distributed-lock]
posts: [lap-lich-job-phan-tan-quartz-cluster, thanh-toan-ipn-muon-va-doi-soat, cron-job]
related: [distributed-batch-job-lease-fencing, idempotency-distributed-systems, payment-reconciliation-late-ipn]
---

## Trả lời ngắn

`@Scheduled` thuần chạy trên mọi instance, nên job sẽ chạy N lần. ShedLock dùng một bảng khoá để job cố định chỉ chạy trên một instance; Quartz cluster cho lịch động, misfire và chạy bù, phối hợp qua khoá dòng trong DB; Kubernetes CronJob cho job là tiến trình độc lập chạy xong thì thoát. Dù chọn gì, job vẫn phải idempotent vì node chết có thể làm job chạy lại.

## Giải thích sâu

### Quartz: Job, JobDetail, Trigger

- `Job`: class chứa code; Quartz tạo instance mới mỗi lần chạy để các lần chạy không chia sẻ trạng thái qua field. Trạng thái giữa các lần để trong `JobDataMap` hoặc DB nghiệp vụ.
- `JobDetail`: một bản đăng ký của Job với tên và dữ liệu (mỗi merchant một bản).
- `Trigger`: lịch; một JobDetail có thể có nhiều trigger.

### Quartz cluster tránh chạy trùng

Mọi node dùng chung bảng `QRTZ_*`. Muốn lấy trigger tới hạn, node phải giành dòng `TRIGGER_ACCESS` trong `QRTZ_LOCKS` bằng `SELECT … FOR UPDATE`, đánh dấu trigger đã nhận rồi mới nhả. Điều kiện: `isClustered=true`, `instanceId` khác nhau, đồng hồ đồng bộ, không có instance non-cluster trỏ vào cùng bảng. Node chết thì node khác phát hiện qua check-in và chạy lại job có `requestsRecovery`.

`@DisallowConcurrentExecution` cấm chồng lần chạy của cùng `JobKey` (có hiệu lực giữa các node); hai JobDetail cùng class vẫn chạy song song. **Misfire**: lỡ giờ quá `misfireThreshold` (mặc định 60 giây); chọn instruction theo nghiệp vụ (chạy bù một lần, bỏ qua, chạy bù tất cả).

### So sánh

| | ShedLock | Quartz cluster | K8s CronJob |
|---|---|---|---|
| Phù hợp | Job cố định, một instance | Lịch động, chạy bù, API đổi lịch | Tiến trình độc lập |
| Chi phí | Một bảng | 11 bảng, khoá DB | Pod mới mỗi lần, JVM khởi động chậm |
| Misfire | Không | Có | `startingDeadlineSeconds` |

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "4m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Job cần chia việc cho nhiều node?" → ShedLock/Quartz chỉ đảm bảo một nơi chạy; muốn song song dùng chunk + `FOR UPDATE SKIP LOCKED`.
- `lockAtMostFor` phải lớn hơn thời gian chạy dài nhất, nếu không khoá hết hạn và instance khác chạy chồng.
- Ý Senior: việc theo kỳ (đối soát ngày) nên tự tính kỳ còn thiếu từ dữ liệu, không dựa vào số lần misfire chạy bù.
- **Hiểu lầm thường gặp:** có ShedLock thì không cần idempotency. Khoá hết hạn, GC pause hay node chết vẫn có thể gây chạy hai lần.
