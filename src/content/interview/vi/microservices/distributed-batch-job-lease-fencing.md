---
title: "Thiết kế job xử lý hàng triệu bản ghi trên nhiều worker thế nào, và lease hết hạn giữa chừng thì sao?"
level: senior
access: max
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
  wrong:
    - "`SKIP LOCKED` chỉ bỏ qua dòng đang bị khoá lúc giành chunk. Nó không biết lease và không huỷ transaction nào."
    - "Ghi hai lần chỉ vô hại khi thao tác idempotent. A có thể ghi đè kết quả của B, hoặc gửi trùng mail, trùng tiền."
    - "JVM không biết gì về một dòng lease trong DB. Thread của A cứ chạy tiếp sau khi hết pause."
---

## Trả lời ngắn

**Planner** chia việc thành chunk, **worker giành chunk bằng lease** (quyền giữ có hạn). Worker pause quá lease thì **fencing** chặn nó ghi, **khoá `UNIQUE`** chặn gửi trùng.

```mermaid
flowchart TD
  P["Planner chia chunk"] --> Q["Bảng chunk PENDING"]
  Q -->|"FOR UPDATE SKIP LOCKED"| W["Worker giữ lease"]
  W -->|"mỗi email"| U["UNIQUE campaign_id + user_id"]
  W -->|"ghi khi owner = mình"| D["Chunk DONE"]
```

**3 ý phải nói:**

1. Tính từ quota nhà cung cấp.
2. Fencing chặn worker cũ ghi kết quả.
3. Khoá `UNIQUE` chặn tác dụng trùng.

## 1. Gửi email cho 10 triệu user mất 2 ngày: nút thắt ở đâu?

Giống chia việc phát tờ rơi: mỗi người nhận một khu, ghi tên lên bảng kèm giờ hết hạn. Quá giờ chưa xong thì người khác nhận lại khu đó.

- 2 ngày / 10 triệu ≈ 17 ms/email: chủ yếu là **chờ mạng**, song song hoá là đúng.
- Giới hạn thật là **quota nhà cung cấp**: 1.000 email/s thì mất gần 3 giờ.

## 2. Worker giành chunk thế nào?

```sql
UPDATE chunk SET status = 'RUNNING', owner = :me, lease_until = now() + interval '5 min'
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id;
```

`SKIP LOCKED` cho mỗi worker bỏ qua chunk đang bị người khác khoá, nên không ai chờ ai.

## 3. GC pause 6 phút mà lease chỉ 5 phút thì sao?

Lease hết hạn **không dừng được** worker cũ; nó tỉnh dậy vẫn chạy tiếp.

- **Fencing**: `UPDATE chunk SET status = 'DONE' WHERE id = ? AND owner = ?`; worker cũ ghi không được.
- **Heartbeat**: gia hạn lease định kỳ.
- Fencing không thu hồi email đã gửi: bảng `UNIQUE (campaign_id, user_id)` chặn lần gửi thứ hai.

## Câu hỏi nối tiếp

- **Sao không dùng Kafka?** Được: mỗi chunk một message, consumer group thay lease; vẫn cần chống trùng.
- **Chunk lỗi mãi thì sao?** Quá N lần thì chuyển `FAILED` để người xem, không retry mãi.
- **Bẫy:** "Redis lock có TTL đảm bảo chỉ một worker chạy." Pause dài hơn TTL phá vỡ điều đó; cần fencing.
