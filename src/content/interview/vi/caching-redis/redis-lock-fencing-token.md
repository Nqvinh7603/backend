---
title: "Redis lock có an toàn khi failover hay GC pause không? Redlock và fencing token giải quyết được gì?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
---

## Trả lời ngắn

**Không tuyệt đối.** Master chết trước khi replicate key lock: replica lên thay **không có lock**, process thứ hai lấy được. Process giữ lock bị **GC pause lâu hơn TTL**: lock hết hạn, người khác lấy, process cũ tỉnh dậy **vẫn ghi**. **Redlock** giảm rủi ro failover (lấy lock trên đa số N node độc lập) nhưng không chống được pause. Cách đúng cho tính đúng đắn là **fencing token**: tài nguyên đích **từ chối thao tác mang token cũ hơn**.

## 1. Fencing token hoạt động thế nào?

Mỗi lần cấp lock kèm **một số tăng dần** (ví dụ `INCR lock:res:fence`). Mọi thao tác ghi gửi kèm token, và storage kiểm tra:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;
-- 0 dòng bị cập nhật: token cũ, bị từ chối
```

| Bước | Ai | Token | Kết quả |
|---|---|---|---|
| 1 | A lấy lock rồi bị pause | 33 | |
| 2 | Lock hết hạn, B lấy lock và ghi | 34 | Thành công |
| 3 | A tỉnh dậy, ghi | 33 | **Bị từ chối** |

Redis lock không tự sinh token tăng đơn điệu an toàn qua failover, nên nhiều đội dùng **ZooKeeper/etcd** (zxid, revision) cho việc này.

## 2. Việc chạy lâu hơn TTL thì sao?

- **Watchdog** gia hạn TTL khi process còn sống (Redisson): giảm hết hạn oan, không chống pause.
- **Chia bước nhỏ có checkpoint**, kiểm còn giữ lock trước mỗi bước.
- **Việc rất dài**: trạng thái trong DB (`status = PROCESSING, owner, heartbeat_at`) thay cho lock.

## 3. Khi nào dùng lock của DB?

Khi tài nguyên cần bảo vệ **nằm trong chính DB đó**: `SELECT ... FOR UPDATE`, optimistic lock bằng cột `version`, hoặc advisory lock (`pg_advisory_xact_lock`). Lock và dữ liệu **cùng một transaction**, không có khoảng hở như lock ngoài.

Redis lock hợp để **tránh làm trùng việc tốn kém** (cron chạy một instance), nơi thỉnh thoảng trùng cũng không sai nghiệp vụ.

## Tóm tắt

- Lock Redis có thể mất khi failover hoặc pause.
- Redlock giảm rủi ro failover, không chống pause.
- Fencing token: storage từ chối token cũ.
- Tài nguyên trong DB: dùng lock của DB.
- Phân loại lock "hiệu quả" và "đúng đắn" trước khi chọn.

## Câu hỏi nối tiếp

- **Redlock cần bao nhiêu node?** Thường 5 master độc lập, phải thắng 3.
- **Tranh luận về Redlock là gì?** Kleppmann với antirez: Redlock dựa vào giả định đồng hồ và độ trễ có giới hạn.
- **Bẫy:** "Redlock là lock phân tán an toàn tuyệt đối." Không có fencing thì process bị pause vẫn ghi đè được.
