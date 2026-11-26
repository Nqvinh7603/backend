---
title: "Thiết kế job xử lý hàng triệu bản ghi trên nhiều worker thế nào, và lease hết hạn giữa chừng thì sao?"
level: senior
access: pro
order: 200
tags: [batch, lease, fencing, scheduling]
posts: [lap-lich-job-phan-tan-quartz-cluster]
related: [distributed-scheduled-jobs-quartz-shedlock, idempotency-distributed-systems]
---

## Trả lời ngắn

Tách thành một job lập kế hoạch chạy trên một node chia việc thành chunk, và nhiều worker giành chunk bằng lease (`FOR UPDATE SKIP LOCKED`). Mỗi đơn vị việc idempotent theo khoá nghiệp vụ trong bảng `UNIQUE`. Khi worker bị GC pause quá lease và worker khác đã nhận lại chunk, hai worker cùng làm: chặn ghi bằng fencing (chỉ chủ lease hiện tại được ghi) và chặn tác dụng trùng bằng idempotency từng tác vụ.

## Giải thích sâu

### Ví dụ: gửi email cho 10 triệu user mất 2 ngày

2 ngày / 10 triệu ≈ 17 ms/email tuần tự: nút thắt là chờ mạng, nên song song hoá là đúng hướng. Nhưng giới hạn thật là quota nhà cung cấp email: 1.000 email/s là gần 3 giờ; nhanh hơn phải nâng gói hoặc chia nhiều nhà cung cấp.

```sql
UPDATE chunk SET owner = :me, lease_until = now() + interval '5 min', attempts = attempts + 1
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

Chunk có trạng thái, số lần thử, lỗi cuối; lỗi quá N lần thì chuyển `FAILED` để người xem, không retry mãi.

### GC pause 6 phút, lease 5 phút

Worker cũ tỉnh dậy vẫn tiếp tục gửi, worker mới cũng gửi → có thể gửi trùng.
- **Fencing**: `UPDATE chunk SET status='DONE' WHERE id = ? AND owner = ?` (hoặc fencing token tăng dần), worker cũ không ghi được kết quả.
- **Heartbeat**: gia hạn lease định kỳ và kiểm còn giữ lease trước mỗi lô nhỏ.
- Fencing không thu hồi được việc đã làm, nên mỗi email có khoá `campaign_id + user_id` trong bảng `UNIQUE`: lần thứ hai bị chặn ở đó.

Đây cũng chính là giới hạn của mọi distributed lock có TTL.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Sao không dùng Kafka?" → được: publish mỗi chunk thành message, consumer group thay lease; vẫn cần idempotency.
- Ý Senior: tính toán ngược từ rate limit của bên ngoài trước khi tối ưu code.
- Có metric tiến độ (chunk DONE/total), tốc độ, tỉ lệ lỗi; có cách pause/resume campaign.
- **Hiểu lầm thường gặp:** Redis lock với TTL đảm bảo chỉ một worker chạy. Pause dài hơn TTL phá vỡ điều đó; cần fencing token.
