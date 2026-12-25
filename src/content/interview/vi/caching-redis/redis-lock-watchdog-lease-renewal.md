---
title: "Công việc dài hơn TTL lock Redis: gia hạn (watchdog) được không, bẫy gì?"
level: senior
access: max
order: 450
subtopic: redis-patterns
tier: extended
tags: [distributed-lock, redis, lease, redisson]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-lock-fencing-token, redis-pipeline-transaction-lua]
quiz:
  question: "Lock TTL 30s, job trung bình 25s nhưng p99 là 90s. Bạn chỉ tăng TTL lên 120s. Rủi ro lớn nhất?"
  options:
    - "Redis hết RAM vì key sống lâu"
    - "Process chết hoặc treo vẫn giữ lock 120s, chặn worker khác; pause dài hơn TTL thì hai worker vẫn chạy chồng"
    - "Lua script không xoá được key TTL dài"
    - "Redisson không hỗ trợ TTL > 30s"
  answer: 1
  why: "TTL dài làm chậm failover khi holder chết im. Hai process vẫn có thể chạy chồng nếu pause > TTL ngắn; TTL dài chỉ hoãn lỗi. Watchdog gia hạn có kiểm soát + fencing tốt hơn TTL cố định quá lớn."
  wrong:
    - "Một key lock chỉ vài chục byte, sống 30 hay 120 giây cũng không đáng kể với RAM."
    - "Lua xoá key bằng `DEL` như mọi client. TTL dài hay ngắn không ảnh hưởng."
    - "Redisson cho đặt lease time tuỳ ý. 30 giây chỉ là mặc định của watchdog."
---

## Trả lời ngắn

**TTL ngắn** + **watchdog** (Lua, token), không TTL khổng lồ. Ghi quan trọng vẫn cần **fencing**.

```mermaid
flowchart TD
  L["SET NX PX"] --> W["Việc"]
  W --> R{"Gia hạn?"}
  R -->|"có"| W
  R -->|"crash"| X["TTL mở lock"]
```

**3 ý phải nói:**

1. TTL ngắn + renew an toàn hơn một TTL rất dài.
2. Renew phải **atomic** và chỉ khi token còn là của mình.
3. Renew không thay **fencing token** khi ghi storage.

## 1. Watchdog (Redisson) làm gì?

Giống gia hạn thuê phòng: chỉ gia hạn khi vẫn ở trong phòng (thread còn chạy, token đúng), không khoá vĩnh viễn khi đã bỏ đi.

- Thread nền gọi Lua: `if GET == token then PEXPIRE`.
- Process crash → không renew → lock mở sau TTL.
- **Không renew vô hạn** trên job không có timeout: đặt deadline nghiệp vụ.

Cơ bản `SET NX PX`: [distributed lock basics](https://steelreed.com/interview/caching-redis/redis-distributed-lock-basics/).

## 2. Bẫy hay gặp?

| Bẫy | Hậu quả |
|---|---|
| TTL >> thời gian chạy | Holder chết: lock kẹt lâu |
| Client `EXPIRE` tách `GET` | Gia hạn nhầm lock của người khác |
| Renew khi job đã xong (quên unlock) | Lock sống thêm TTL |
| Chỉ lock Redis, ghi DB | GC pause: hai worker ghi chồng |

Pause/failover: [fencing token](https://steelreed.com/interview/caching-redis/redis-lock-fencing-token/).

## 3. Khi nào không dùng renew?

- Công việc **phải** có upper bound; scheduler chia nhỏ batch.
- **DB lock** (`FOR UPDATE`) hoặc optimistic version đủ cho dữ liệu trong một DB.
- Chỉ **giảm thundering herd** (một node build cache): lock ngắn, miss thì chấp nhận duplicate work.

## Câu hỏi nối tiếp

- **Redlock có thay watchdog?** Redlock giảm rủi ro multi-master; không chống pause, không thay fencing.
- **Renew mỗi giây?** Tải Redis; thường renew sau mỗi 1/3 TTL (Redisson: 10 giây một lần với TTL 30 giây).
- **Bẫy:** "Watchdog làm lock an toàn tuyệt đối." Vẫn cần fencing hoặc lock trong DB cho dữ liệu quan trọng.