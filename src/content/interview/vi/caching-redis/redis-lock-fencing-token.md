---
title: "Redis lock có an toàn khi failover hay GC pause không? Redlock và fencing token giải quyết được gì?"
level: senior
access: pro
order: 190
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
---

## Trả lời ngắn

Không tuyệt đối. Khi master chết trước khi replicate key lock, replica mới lên không có lock và process thứ hai lấy được. Khi process giữ lock bị GC pause lâu hơn TTL, lock hết hạn, người khác lấy, rồi process cũ tỉnh dậy vẫn ghi. Redlock giảm rủi ro failover bằng cách lấy lock trên đa số N node độc lập, nhưng không chống được pause. Cách đúng cho tính đúng đắn là fencing token: tài nguyên đích từ chối thao tác mang token cũ hơn.

## Giải thích sâu

### Fencing token

Mỗi lần cấp lock kèm một số tăng dần (ví dụ `INCR lock:res:fence`). Mọi thao tác ghi gửi kèm token, và storage kiểm tra:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;
-- 0 row updated => token cũ, bị từ chối
```

Client A (token 33) pause, lock hết hạn, B lấy token 34 và ghi. A tỉnh dậy ghi với 33 và bị từ chối. Lưu ý Redis lock không tự sinh token tăng đơn điệu một cách an toàn qua failover, nên nhiều đội dùng ZooKeeper/etcd (zxid, revision) cho việc này.

### Việc chạy lâu hơn TTL

- Watchdog gia hạn TTL định kỳ khi process còn sống (Redisson). Không chống pause nhưng giảm hết hạn oan.
- Chia việc thành bước nhỏ có checkpoint, kiểm tra còn giữ lock trước mỗi bước.
- Với việc rất dài, dùng trạng thái trong DB (`status = PROCESSING, owner, heartbeat_at`) thay cho lock.

### Khi nào dùng lock của DB

Khi tài nguyên cần bảo vệ nằm trong chính DB đó: `SELECT ... FOR UPDATE`, optimistic lock bằng cột `version`, hoặc advisory lock (`pg_advisory_xact_lock`). Lock và dữ liệu cùng một transaction nên không có khoảng hở như lock ngoài. Redis lock hợp để tránh làm trùng việc tốn kém (cron chạy một instance), nơi thỉnh thoảng trùng cũng không sai nghiệp vụ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc tranh luận Kleppmann với antirez: Redlock dựa vào giả định đồng hồ và độ trễ có giới hạn.
- Ý Senior: phân loại lock "hiệu quả" và lock "đúng đắn" trước khi chọn công cụ.
- Hỏi tiếp: Redlock cần bao nhiêu node? Thường là 5 master độc lập, cần thắng 3.
- **Hiểu lầm thường gặp:** Redlock là lock phân tán an toàn tuyệt đối. Không có fencing thì process bị pause vẫn ghi đè được.
