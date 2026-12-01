---
title: "Thiết kế job xử lý hàng triệu bản ghi trên nhiều worker thế nào, và lease hết hạn giữa chừng thì sao?"
level: senior
access: pro
order: 620
subtopic: distributed-jobs
tags: [batch, lease, fencing, scheduling]
posts: [lap-lich-job-phan-tan-quartz-cluster]
related: [distributed-scheduled-jobs-quartz-shedlock, idempotency-distributed-systems, redis-lock-fencing-token]
quiz:
  question: "Worker A giành chunk với lease 60 giây rồi bị GC pause 90 giây; worker B đã lấy lại chunk. A tỉnh dậy định ghi kết quả. Cái gì chặn A?"
  options:
    - "`FOR UPDATE SKIP LOCKED` tự huỷ transaction của A khi lease hết"
    - "Không cần chặn: A và B cho cùng kết quả nên ghi hai lần vô hại"
    - "JVM tự ngắt thread của A khi lease trong DB hết hạn"
    - "Fencing: lệnh ghi kèm `WHERE owner = ?` hoặc token tăng dần nên A bị từ chối"
  answer: 3
  why: "Lease hết hạn không dừng được worker cũ; chỉ điều kiện ở chỗ ghi (fencing) mới từ chối nó. `SKIP LOCKED` chỉ giúp giành chunk, không biết gì về việc lease đã hết."
---

## Trả lời ngắn

Một **planner** chia việc thành chunk, **nhiều worker giành chunk bằng lease** (`FOR UPDATE SKIP LOCKED`). Worker bị GC pause quá lease thì **fencing** chặn nó ghi kết quả, còn **idempotency từng tác vụ** (bảng `UNIQUE`) chặn tác dụng trùng.

```mermaid
flowchart TD
  P["Planner chia chunk"] --> Q["Bảng chunk PENDING"]
  Q -->|"FOR UPDATE SKIP LOCKED"| W["Worker giữ lease"]
  W -->|"mỗi email"| U["UNIQUE campaign_id + user_id"]
  W -->|"ghi khi owner = mình"| D["Chunk DONE"]
```

**3 ý phải nói:**

1. Một **planner** chia chunk, nhiều **worker giành chunk bằng lease** + `SKIP LOCKED`; tính ngược từ **quota nhà cung cấp** trước khi tối ưu code.
2. GC pause dài hơn lease thì worker cũ vẫn chạy: **fencing** (`WHERE owner = ?` hoặc token tăng dần) chặn nó ghi kết quả.
3. Fencing không thu hồi việc đã làm: **idempotency từng tác vụ** qua bảng `UNIQUE` chặn gửi trùng.

## 1. Gửi email cho 10 triệu user mất 2 ngày: nút thắt ở đâu?

- 2 ngày / 10 triệu ≈ **17 ms/email** tuần tự: nút thắt là **chờ mạng**, song song hoá là đúng hướng.
- Giới hạn thật là **quota nhà cung cấp**: 1.000 email/s ≈ gần 3 giờ; nhanh hơn phải nâng gói hoặc chia nhiều nhà cung cấp.
- Tính ngược từ rate limit bên ngoài **trước khi** tối ưu code.

## 2. Worker giành chunk thế nào?

```sql
UPDATE chunk SET owner = :me, lease_until = now() + interval '5 min', attempts = attempts + 1
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

- Chunk có **trạng thái, số lần thử, lỗi cuối**.
- Lỗi quá N lần → `FAILED` để người xem, không retry mãi.

## 3. GC pause 6 phút, lease 5 phút thì sao?

Worker cũ tỉnh dậy vẫn gửi, worker mới cũng gửi → **gửi trùng**.

- **Fencing**: `UPDATE chunk SET status='DONE' WHERE id = ? AND owner = ?` (hoặc fencing token tăng dần): worker cũ không ghi được kết quả.
- **Heartbeat**: gia hạn lease định kỳ, kiểm còn giữ lease trước mỗi lô nhỏ.
- Fencing **không thu hồi được việc đã làm**: mỗi email có khoá `campaign_id + user_id` trong bảng `UNIQUE`, lần hai bị chặn ở đó.

## Câu hỏi nối tiếp

- **Sao không dùng Kafka?** Được: mỗi chunk một message, consumer group thay lease; vẫn cần idempotency.
- **Vận hành campaign thế nào?** Metric tiến độ (chunk DONE/total), tốc độ, tỉ lệ lỗi; có pause/resume.
- **Bẫy:** "Redis lock với TTL đảm bảo chỉ một worker chạy." Pause dài hơn TTL phá vỡ điều đó; cần fencing token.

::::deep[Đây là giới hạn của mọi distributed lock có TTL]
Lock có TTL chỉ nói "không ai khác lấy được khoá **trong khoảng thời gian này**". Tiến trình giữ khoá có thể bị dừng (GC, swap, VM bị tạm dừng) lâu hơn TTL mà không biết. Cách duy nhất an toàn là để **nơi nhận ghi** (DB, storage) kiểm: mỗi lần cấp khoá kèm một số tăng dần (fencing token), nơi ghi từ chối token cũ hơn token lớn nhất đã thấy.
::::
