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

`@Scheduled` chạy trên mọi instance, nên ba pod là ba lần chạy. Lịch cố định thì thêm ShedLock, lịch động thì dùng Quartz cluster. Cách nào job cũng phải idempotent, tức chạy lại không gây hại.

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

## 1. ShedLock chỉ cho một pod chạy job

Job hỏi trạng thái thanh toán chạy mỗi 5 phút. Lên ba pod thì đúng 10:05 cả ba cùng hỏi cổng thanh toán. Có ShedLock, pod nào giành được dòng trong bảng khoá thì chạy, hai pod kia bỏ lượt.

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "15m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

`lockAtLeastFor` giữ khoá ít nhất 30 giây, phòng khi đồng hồ các pod lệch nhau.

## 2. Chọn `lockAtMostFor` đủ dài

Khoá 5 phút, job chạy 12 phút thì từ phút thứ 5 khoá đã hết hạn. Tới lịch kế tiếp, pod khác lấy được khoá, chạy chồng lên. ShedLock không ngắt job cũ, mặc định cũng không tự gia hạn khoá. Vì vậy đặt `lockAtMostFor` dài hơn hẳn lần chạy lâu nhất.

## 3. Khi nào dùng Quartz hoặc CronJob

Thử ShedLock trước vì chỉ tốn một bảng. Chuyển sang Quartz khi người dùng tự đặt lịch, hoặc lỡ giờ thì phải chạy bù.

Đổi lại phải quản lý 11 bảng `QRTZ_*`. Các node giành trigger bằng `SELECT … FOR UPDATE` trên `QRTZ_LOCKS`, cần `isClustered=true`, `instanceId` khác nhau và đồng hồ đồng bộ. Trễ quá `misfireThreshold` (mặc định 60 giây) thì chạy bù hay bỏ qua tuỳ cấu hình.

Kubernetes CronJob hợp với việc tách khỏi app, mỗi lần dựng một pod.

## Câu hỏi nối tiếp

- **Muốn nhiều node cùng làm một job lớn?** Chia chunk rồi giành bằng `FOR UPDATE SKIP LOCKED`. ShedLock chỉ cho một nơi chạy.
- **Đối soát ngày bị lỡ vài hôm thì sao?** Tự tính các ngày còn thiếu từ dữ liệu, đừng trông vào misfire.
- **Bẫy:** Có ShedLock rồi bỏ idempotency thì khoá hết hạn một lần là dữ liệu bị xử lý hai lần.
