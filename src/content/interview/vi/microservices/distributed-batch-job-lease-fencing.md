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
  question: "Worker A giành chunk với lease 60 giây rồi bị GC pause 90 giây; worker B đã lấy lại chunk. A chạy tiếp và định ghi kết quả. Cái gì chặn A?"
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

Planner chia việc thành chunk, worker giành chunk bằng lease, tức quyền giữ có hạn giờ. Lease hết mà worker cũ còn chạy thì fencing chặn nó ghi, khoá `UNIQUE` chặn gửi trùng.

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

## 1. Tính số worker theo quota nhà cung cấp

Gửi 10 triệu email mất 2 ngày, tức 17 ms một email. Phần lớn là chờ mạng, nên gửi song song sẽ nhanh lên nhiều.

Trước khi thêm worker, hỏi quota của nhà cung cấp. Họ cho 1.000 email/s thì nhanh nhất cũng mất 10.000 giây, gần 3 giờ. Thêm worker quá mức đó chỉ nhận về lỗi quá tải.

## 2. Giành chunk bằng một câu `UPDATE`

```sql
UPDATE chunk SET status = 'RUNNING', owner = :me, lease_until = now() + interval '5 min'
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id;
```

Câu này lấy một chunk chưa ai làm, hoặc chunk đã quá hạn. Hai worker chạy cùng lúc thì `SKIP LOCKED` cho bên thứ hai bỏ qua dòng đang khoá, lấy chunk kế tiếp.

## 3. Fencing chặn worker đã hết lease

Lease 5 phút, worker A bị GC pause 6 phút, B nhận lại chunk. A tỉnh dậy không biết đã mất lease, cứ làm tiếp. Phải chặn A ở chỗ ghi: `UPDATE chunk SET status = 'DONE' WHERE id = ? AND owner = ?`. `owner` giờ là B nên A sửa 0 dòng. Đó là fencing.

Worker khoẻ gia hạn lease định kỳ (heartbeat) để không bị lấy mất chunk.

Email đã gửi thì fencing không kéo về được. Trước mỗi lần gửi, chèn một dòng vào bảng có `UNIQUE (campaign_id, user_id)`; bị trùng thì bỏ qua người đó.

## Câu hỏi nối tiếp

- **Sao không dùng Kafka?** Dùng được. Mỗi chunk là một message, consumer group thay cho lease, nhưng vẫn phải chống trùng.
- **Chunk cứ lỗi mãi thì sao?** Quá N lần thử thì chuyển `FAILED` cho người xem.
- **Bẫy:** Dựa vào Redis lock có TTL thì chỉ một lần pause dài hơn TTL là có hai worker cùng ghi. Vẫn cần fencing.
