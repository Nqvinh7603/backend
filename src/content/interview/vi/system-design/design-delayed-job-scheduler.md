---
status: hidden
title: "Thiết kế dịch vụ hẹn giờ chạy job (delayed job) cho 10 triệu lời nhắc mỗi ngày, không mất và không chạy trùng?"
level: senior
access: pro
order: 660
subtopic: deep-designs
tags: [scheduler, delayed-job, lease, at-least-once, skip-locked]
posts: [thiet-ke-he-thong-thong-bao]
related: [distributed-scheduled-jobs-quartz-shedlock, distributed-batch-job-lease-fencing, design-notification-system]
quiz:
  question: "Worker lấy job tới hạn, đổi trạng thái `RUNNING`, rồi chết. Thiết kế nào bảo đảm job vẫn chạy?"
  options:
    - "`RUNNING` có lease hết hạn; quá hạn thì worker khác nhận lại"
    - "Xoá job khỏi bảng ngay khi lấy ra để không chạy trùng"
    - "Dùng `@Scheduled` trên mọi instance cùng quét bảng"
    - "Tăng số worker để job khác bù vào"
  answer: 0
  why: "Lease cho at-least-once: worker chết thì job được nhận lại sau khi hết hạn. Xoá ngay khi lấy là at-most-once, worker chết là mất job. Vì có thể chạy lại nên job phải idempotent."
  wrong:
    - "Xoá ngay là at-most-once: worker chết sau khi xoá thì job mất hẳn, không ai chạy lại."
    - "`@Scheduled` chỉ quyết định lúc nào quét. Job mang `RUNNING` của worker đã chết vẫn kẹt, không instance nào nhận lại."
    - "Thêm worker giúp chạy job khác nhanh hơn, còn job đang kẹt ở `RUNNING` vẫn không ai đụng tới."
---

## Trả lời ngắn

Lưu job vào **bảng có index theo `run_at`**; poller lấy job tới hạn bằng **`SKIP LOCKED`**, gắn **lease** (hạn giữ) rồi đẩy sang queue. Job phải **idempotent**.

```mermaid
flowchart TD
  A["API: tạo job, run_at"] --> T["Bảng job, index run_at"]
  P["Poller mỗi giây"] --> T
  P -->|"SKIP LOCKED, lease"| Q["Queue thực thi"]
  Q --> W["Worker chạy, đánh dấu DONE"]
```

**3 ý phải nói:**

1. SKIP LOCKED: nhiều poller không giành nhau.
2. Lease hết hạn thì nhận lại: không mất job.
3. At-least-once, nên job idempotent.

## 1. Vì sao không `@Scheduled` quét bảng?

Giống hộp nhắc việc theo ngày: mỗi sáng chỉ mở ngăn của hôm nay. 10 triệu job/ngày ≈ 115 job/s, đỉnh 8 giờ sáng gấp 10 lần. Mọi instance cùng `@Scheduled` thì chạy trùng; một instance thì chết là dừng cả hệ thống.

## 2. Lấy job thế nào?

```sql
SELECT id FROM job WHERE status = 'PENDING' AND run_at <= now()
ORDER BY run_at LIMIT 500 FOR UPDATE SKIP LOCKED;
-- rồi UPDATE status = 'RUNNING', lease_until = now() + 5 phút
```

## 3. Khi quy mô lớn hơn?

| Vấn đề | Cách làm |
| --- | --- |
| Bảng quá lớn | chia partition theo ngày, xoá partition cũ |
| Job sắp tới hạn | Redis sorted set theo giờ chạy, lấy bằng `ZRANGEBYSCORE` |
| Huỷ, dời lịch | cập nhật `run_at` có điều kiện theo `version` |

## Câu hỏi nối tiếp

- **GC pause dài hơn lease?** Dùng fencing token; xem [lease và fencing](https://steelreed.com/interview/microservices/distributed-batch-job-lease-fencing/).
- **Trễ bao nhiêu thì được?** Lời nhắc trễ vài giây được; OTP không đi đường này.
- **Bẫy:** "Kafka có hẹn giờ sẵn." Kafka không hẹn giờ từng tin; cần tầng lịch riêng.
