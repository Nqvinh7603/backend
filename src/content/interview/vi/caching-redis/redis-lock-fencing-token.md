---
status: hidden
title: "Redis lock có an toàn khi failover hay GC pause không? Redlock và fencing token giải quyết được gì?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "Redlock giảm rủi ro mất lock khi failover. A bị pause sau khi đã lấy lock, và 5 node không biết điều đó."
    - "TTL dài hơn chỉ giảm xác suất. Một pause dài hơn TTL mới vẫn cho ra hai bên cùng ghi."
    - "Lua so token chỉ giúp A không xoá nhầm lock của B. Nó không chặn lệnh ghi của A vào storage."
---

## Trả lời ngắn

**Không tuyệt đối**: failover hay GC pause dài hơn TTL làm hai process cùng tưởng giữ lock. Muốn đúng thì dùng **fencing token**: nơi lưu **từ chối token cũ**.

```mermaid
flowchart TD
  Q{"Làm trùng có sai nghiệp vụ?"} -->|"không, chỉ tốn"| R["Redis lock là đủ"]
  Q -->|"có"| D{"Dữ liệu nằm trong DB?"}
  D -->|"có"| DB["FOR UPDATE, cột version"]
  D -->|"không"| F["Fencing token"]
```

**3 ý phải nói:**

1. Lock Redis có thể mất.
2. Token tăng dần, token cũ bị từ chối.
3. Dữ liệu trong DB thì dùng lock DB.

## 1. Fencing token hoạt động thế nào?

Giống vé số thứ tự ở ngân hàng: quầy chỉ phục vụ số mới hơn số vừa gọi, người cầm số cũ quay lại cũng bị từ chối.

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;   -- 0 dòng: token cũ, bị từ chối
```

| Bước | Ai | Token | Kết quả |
|---|---|---|---|
| 1 | A lấy lock rồi bị pause | 33 | |
| 2 | lock hết hạn, B lấy và ghi | 34 | thành công |
| 3 | A tỉnh dậy, ghi | 33 | **bị từ chối** |

## 2. Việc chạy lâu hơn TTL thì sao?

- Tự gia hạn khi process còn sống (watchdog của Redisson): giảm hết hạn oan, không chống được pause.
- Việc rất dài: lưu trạng thái trong DB (`status`, `owner`, `heartbeat_at`) thay cho lock.

## 3. Khi nào dùng lock của DB?

Khi dữ liệu cần bảo vệ nằm trong chính DB: `SELECT ... FOR UPDATE` hoặc cột `version`. Lock và dữ liệu chung một transaction, không có kẽ hở. Redis lock hợp để tránh làm trùng việc tốn kém, như cron chỉ chạy ở một instance.

## Câu hỏi nối tiếp

- **Redlock là gì?** Lấy lock trên đa số trong 5 Redis độc lập; giảm rủi ro failover, không chống được pause.
- **Lấy token tăng dần ở đâu cho chắc?** ZooKeeper hoặc etcd (có số revision tăng dần).
- **Bẫy:** "Redlock là lock an toàn tuyệt đối." Không có fencing thì process bị pause vẫn ghi đè được.
