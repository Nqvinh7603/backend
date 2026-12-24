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
  wrong:
    - "Mặc định ShedLock không tự gia hạn. Khoá hết hạn đúng theo `lockAtMostFor` dù job còn đang chạy."
    - "ShedLock chỉ giữ và nhả khoá. Nó không ngắt thread nào, job vẫn chạy tiếp đủ 12 phút."
    - "Khoá nằm ở kho chung như bảng DB hay Redis, nên có hiệu lực trên mọi instance chứ không riêng một JVM."
---

## Trả lời ngắn

`@Scheduled` thuần chạy trên **mọi instance**, nên job chạy N lần. Job cố định dùng **ShedLock**, lịch động dùng **Quartz cluster**; chọn gì thì job **vẫn phải idempotent**.

```mermaid
flowchart TD
  A["@Scheduled: chạy N lần"] --> B["Job kiểu gì?"]
  B -->|"lịch cố định"| S["ShedLock: một bảng khoá"]
  B -->|"lịch động, chạy bù"| Q["Quartz cluster"]
  B -->|"tiến trình riêng"| K["Kubernetes CronJob"]
```

**3 ý phải nói:**

1. `lockAtMostFor` lớn hơn lần chạy dài nhất.
2. Quartz cluster khoá bằng bảng DB.
3. Job vẫn phải idempotent.

## 1. ShedLock dùng thế nào?

Giống phòng họp có tấm biển "đang dùng tới 10 giờ": ai treo biển trước thì được vào. Quá giờ trên biển thì người khác được vào, dù cuộc họp cũ chưa xong.

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "15m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

`lockAtMostFor` phải **lớn hơn thời gian chạy dài nhất**. Hết hạn thì khoá được nhả dù job chưa xong, và ShedLock **không ngắt** job đang chạy: hai lần chạy chồng nhau.

## 2. Ba lựa chọn so với nhau thế nào?

| | ShedLock | Quartz cluster | K8s CronJob |
|---|---|---|---|
| Hợp với | Job cố định | Lịch động, chạy bù khi lỡ giờ | Tiến trình độc lập |
| Chi phí | Một bảng | 11 bảng, khoá DB | Pod mới mỗi lần |

## 3. Quartz cluster tránh chạy trùng thế nào?

- Mọi node dùng chung bảng `QRTZ_*`, giành trigger bằng `SELECT … FOR UPDATE` trên `QRTZ_LOCKS`.
- Cần `isClustered=true`, `instanceId` khác nhau, **đồng hồ các máy đồng bộ**.
- Lỡ giờ quá `misfireThreshold` (mặc định 60 giây) thì chọn: chạy bù một lần hay bỏ qua.

## Câu hỏi nối tiếp

- **Cần chia việc cho nhiều node?** ShedLock, Quartz chỉ đảm bảo một nơi chạy; song song thì chia chunk + `FOR UPDATE SKIP LOCKED`.
- **Đối soát ngày bị lỡ vài lần?** Tự tính các kỳ còn thiếu từ dữ liệu, không dựa vào misfire.
- **Bẫy:** "Có ShedLock thì không cần idempotency." Khoá hết hạn, GC pause hay node chết vẫn có thể gây chạy hai lần.
