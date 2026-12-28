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

Job nằm trong bảng có index theo `run_at`. Mỗi giây, poller lấy job tới hạn, ghi hạn giữ (lease) rồi đẩy sang queue cho worker.

```mermaid
flowchart TD
  A["API: tạo job, run_at"] --> T["Bảng job, index run_at"]
  P["Poller mỗi giây"] --> T
  P -->|"SKIP LOCKED, lease"| Q["Queue thực thi"]
  Q --> W["Worker chạy, đánh dấu DONE"]
```

**3 ý phải nói:**

1. `SKIP LOCKED`: nhiều poller không giành nhau một job.
2. Lease hết hạn thì nhận lại job.
3. At-least-once, nên job phải idempotent.

## 1. Tải trung bình 115 job/s, đỉnh 8 giờ sáng gấp 10

10 triệu lời nhắc chia cho 86.400 giây ra khoảng 115 job mỗi giây. Nhiều người đặt nhắc vào 8 giờ sáng, giả sử đỉnh gấp 10 thì là 1.150 job mỗi giây.

Nếu chỉ một instance chạy `@Scheduled` quét bảng, instance đó chết là không ai được nhắc. Bật trên mọi instance mà không khoá dòng thì hai máy đọc trúng cùng một job và người dùng nhận hai tin. Vì vậy cho nhiều poller chạy song song và để database chia dòng.

## 2. Poller nhận job bằng `SKIP LOCKED` và lease 5 phút

```sql
-- trong một transaction
SELECT id FROM job WHERE status = 'PENDING' AND run_at <= now()
ORDER BY run_at LIMIT 500 FOR UPDATE SKIP LOCKED;
UPDATE job SET status = 'RUNNING', lease_until = now() + interval '5 minutes'
WHERE id = ANY(:ids);

-- chạy định kỳ: trả job quá hạn giữ về hàng chờ
UPDATE job SET status = 'PENDING'
WHERE status = 'RUNNING' AND lease_until < now();
```

Dòng đang bị poller khác khoá thì `SELECT` bỏ qua, không đứng chờ. Câu cuối cứu job của worker đã chết, và cả job đã đổi trạng thái nhưng chưa kịp vào queue.

## 3. Chia partition theo ngày khi bảng job phình to

Bảng thêm 10 triệu dòng mỗi ngày, nên chia theo ngày của `run_at` và xoá cả partition cũ. Nếu quét mỗi giây vẫn nặng, nạp trước job của vài phút tới vào Redis sorted set theo giờ chạy, lấy bằng `ZRANGE ... BYSCORE`.

Khi người dùng dời lịch, cập nhật `run_at` kèm điều kiện `version` và `status = 'PENDING'` để không sửa nhầm job đang chạy.

## Câu hỏi nối tiếp

- **GC pause dài hơn lease thì sao?** Hai worker có thể cùng giữ một job. Dùng fencing token, xem [lease và fencing](https://steelreed.com/interview/microservices/distributed-batch-job-lease-fencing/).
- **Trễ bao nhiêu thì chấp nhận được?** Lời nhắc trễ vài giây không sao. OTP không đi đường này.
- **Bẫy:** Định dùng Kafka để hẹn giờ thì sẽ kẹt, vì Kafka không cho đặt giờ giao từng tin. Vẫn cần tầng lịch riêng.
