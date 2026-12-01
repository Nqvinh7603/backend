---
title: "Redis lock có an toàn khi failover hay GC pause không? Redlock và fencing token giải quyết được gì?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
quiz:
  question: "Client A giữ Redis lock thì bị GC pause lâu hơn TTL; B lấy lock và ghi. A tỉnh dậy và ghi tiếp. Cái gì chặn được lần ghi của A?"
  options:
    - "Redlock trên 5 node Redis độc lập"
    - "Tăng TTL lên gấp đôi thời gian chạy trung bình"
    - "Nhả lock bằng Lua so token"
    - "Fencing token: storage từ chối token cũ hơn"
  answer: 3
  why: "Pause xảy ra sau khi đã lấy lock, nên không cơ chế nào phía Redis biết được; chỉ tài nguyên kiểm số token tăng dần mới chặn. Redlock giảm rủi ro failover, không chống được pause."
---

## Trả lời ngắn

**Không tuyệt đối.** Failover có thể làm **mất key lock**, GC pause dài hơn TTL làm hai process cùng tưởng mình giữ lock. **Redlock** giảm rủi ro failover nhưng không chống được pause; muốn đúng đắn thì dùng **fencing token**: tài nguyên **từ chối token cũ hơn**.

```mermaid
flowchart TD
  Q{"Trùng việc có sai nghiệp vụ?"} -->|"không, chỉ tốn"| R["Redis lock là đủ"]
  Q -->|"có"| D{"Tài nguyên nằm trong DB?"}
  D -->|"có"| DB["FOR UPDATE, cột version"]
  D -->|"không"| F["Fencing token,<br/>ZooKeeper hoặc etcd"]
```

**3 ý phải nói:**

1. Lock Redis có thể mất: **master chết trước khi replicate**, hoặc process **pause lâu hơn TTL** rồi tỉnh dậy vẫn ghi.
2. **Fencing token**: mỗi lần cấp lock kèm **số tăng dần**, storage chỉ nhận ghi khi `fence < :token`.
3. Tài nguyên trong DB thì dùng **lock của DB**; phân loại lock **"hiệu quả"** hay **"đúng đắn"** trước khi chọn.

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

## Câu hỏi nối tiếp

- **Redlock cần bao nhiêu node?** Thường 5 master độc lập, phải thắng 3.
- **Tranh luận về Redlock là gì?** Kleppmann với antirez: Redlock dựa vào giả định đồng hồ và độ trễ có giới hạn.
- **Bẫy:** "Redlock là lock phân tán an toàn tuyệt đối." Không có fencing thì process bị pause vẫn ghi đè được.
