---
title: "Chạy scheduled job trên nhiều instance thế nào: Quartz cluster, ShedLock hay Kubernetes CronJob?"
level: mid
access: pro
order: 610
subtopic: distributed-jobs
tags: [scheduling, quartz, shedlock, distributed-lock]
posts: [lap-lich-job-phan-tan-quartz-cluster, thanh-toan-ipn-muon-va-doi-soat, cron-job]
related: [distributed-batch-job-lease-fencing, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "Job báo cáo dùng ShedLock với `lockAtMostFor = 5m`, nhưng có hôm chạy mất 12 phút. Chuyện gì có thể xảy ra?"
  options:
    - "Khoá hết hạn sau 5 phút, một instance khác chạy chồng cùng job"
    - "ShedLock mặc định tự gia hạn khoá tới khi job xong"
    - "ShedLock ngắt job giữa chừng đúng ở phút thứ 5"
    - "Mọi instance đều chạy vì ShedLock chỉ khoá trong một JVM"
  answer: 0
  why: "`lockAtMostFor` phải lớn hơn thời gian chạy dài nhất; hết hạn thì khoá được nhả dù job chưa xong. ShedLock không ngắt job đang chạy, nên hai lần chạy chồng nhau và job phải idempotent."
---

## Trả lời ngắn

`@Scheduled` thuần chạy trên **mọi instance**, nên job chạy N lần. Job cố định dùng **ShedLock**, lịch động và chạy bù dùng **Quartz cluster**, tiến trình độc lập dùng **Kubernetes CronJob**; chọn gì thì job **vẫn phải idempotent**.

```mermaid
flowchart TD
  A["@Scheduled: chạy N lần"] --> B["Job kiểu gì?"]
  B -->|"lịch cố định"| S["ShedLock: một bảng khoá"]
  B -->|"lịch động, chạy bù"| Q["Quartz cluster"]
  B -->|"tiến trình riêng"| K["Kubernetes CronJob"]
```

**3 ý phải nói:**

1. **ShedLock**: `lockAtMostFor` phải **lớn hơn thời gian chạy dài nhất**, nếu không khoá hết hạn và instance khác chạy chồng.
2. **Quartz cluster** phối hợp bằng `SELECT … FOR UPDATE` trên `QRTZ_LOCKS`; cần `isClustered=true` và **đồng hồ đồng bộ**.
3. Khoá hết hạn, GC pause, node chết vẫn có thể gây chạy hai lần: job **phải idempotent**.

## 1. Ba lựa chọn so với nhau thế nào?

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

`lockAtMostFor` phải **lớn hơn thời gian chạy dài nhất**, nếu không khoá hết hạn và instance khác chạy chồng.

## 2. Quartz gồm những khái niệm nào?

- **`Job`**: class chứa code; Quartz tạo **instance mới mỗi lần chạy**, nên trạng thái giữa các lần để trong `JobDataMap` hoặc DB nghiệp vụ.
- **`JobDetail`**: một bản đăng ký của Job với tên và dữ liệu (ví dụ mỗi merchant một bản).
- **`Trigger`**: lịch; một JobDetail có thể có nhiều trigger.

## 3. Quartz cluster tránh chạy trùng thế nào?

- Mọi node dùng chung bảng `QRTZ_*`.
- Lấy trigger tới hạn: giành dòng `TRIGGER_ACCESS` trong `QRTZ_LOCKS` bằng **`SELECT … FOR UPDATE`**, đánh dấu đã nhận rồi mới nhả.
- Điều kiện: `isClustered=true`, `instanceId` khác nhau, **đồng hồ đồng bộ**, không có instance non-cluster trỏ vào cùng bảng.
- Node chết: node khác phát hiện qua check-in, chạy lại job có `requestsRecovery`.

## 4. `@DisallowConcurrentExecution` và misfire?

- `@DisallowConcurrentExecution` cấm chồng lần chạy của **cùng `JobKey`** (có hiệu lực giữa các node); hai JobDetail cùng class vẫn chạy song song.
- **Misfire**: lỡ giờ quá `misfireThreshold` (mặc định **60 giây**); chọn instruction theo nghiệp vụ: chạy bù một lần, bỏ qua, chạy bù tất cả.

## Câu hỏi nối tiếp

- **Cần chia việc cho nhiều node?** ShedLock/Quartz chỉ đảm bảo một nơi chạy; song song thì dùng chunk + `FOR UPDATE SKIP LOCKED`.
- **Việc theo kỳ (đối soát ngày) lỡ vài lần?** Tự tính kỳ còn thiếu từ dữ liệu, không dựa vào số lần misfire chạy bù.
- **Bẫy:** "Có ShedLock thì không cần idempotency." Khoá hết hạn, GC pause hay node chết vẫn có thể gây chạy hai lần.

::::deep[Vì sao Quartz tạo Job mới mỗi lần chạy]
Tạo instance mới mỗi lần để các lần chạy **không chia sẻ trạng thái qua field**: nếu dùng chung một object, hai lần chạy chồng nhau (hoặc lần sau đọc giá trị thừa từ lần trước) dễ gây bug khó thấy. Trạng thái cần giữ giữa các lần đặt vào `JobDataMap` (kèm `@PersistJobDataAfterExecution` nếu muốn lưu lại) hoặc tốt hơn là vào bảng nghiệp vụ, nơi có transaction và audit.
::::
