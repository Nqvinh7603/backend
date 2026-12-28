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
  why: "Process giữ lock chết thì worker khác phải chờ hết TTL, nên TTL càng dài càng lâu mới có người làm thay. Pause dài hơn TTL vẫn làm hai worker chạy chồng, TTL dài chỉ khiến lỗi hiếm hơn. Nên dùng TTL ngắn có watchdog gia hạn, kèm fencing."
  wrong:
    - "Một key lock chỉ vài chục byte, sống 30 hay 120 giây cũng không đáng kể với RAM."
    - "Lua xoá key bằng `DEL` như mọi client. TTL dài hay ngắn không ảnh hưởng."
    - "Redisson cho đặt lease time tuỳ ý. 30 giây chỉ là mặc định của watchdog."
---

## Trả lời ngắn

Được. Đặt TTL ngắn rồi để watchdog gia hạn bằng Lua có kiểm token. Ghi dữ liệu quan trọng vẫn cần fencing.

```mermaid
flowchart TD
  L["SET NX PX"] --> W["Việc"]
  W --> R{"Gia hạn?"}
  R -->|"có"| W
  R -->|"crash"| X["TTL mở lock"]
```

**3 ý phải nói:**

1. TTL ngắn kèm gia hạn, hơn TTL rất dài.
2. Gia hạn atomic, chỉ khi token còn là của mình.
3. Gia hạn không thay fencing token.

## 1. Watchdog của Redisson gia hạn 10 giây một lần

```java
RLock lock = redisson.getLock("job:report");
lock.lock();                 // không truyền leaseTime: TTL 30 giây, watchdog tự gia hạn
try {
    report.run();
} finally {
    lock.unlock();
}
```

Job chạy 90 giây vẫn giữ được lock, vì cứ 10 giây watchdog lại đưa TTL về 30 giây. Process chết thì không còn ai gia hạn, và lock tự mở sau tối đa 30 giây; đặt cứng TTL 120 giây thì worker khác có thể phải chờ đủ 120 giây. Gọi `lock.lock(60, SECONDS)` thì watchdog tắt, lock hết hạn đúng sau 60 giây.

## 2. Tự viết gia hạn: kiểm token và `PEXPIRE` trong một Lua

Lấy lock bằng `SET NX PX` ([cách cơ bản](https://steelreed.com/interview/caching-redis/redis-distributed-lock-basics/)) thì phải tự gia hạn. Gọi `GET` rồi `EXPIRE` thành hai lệnh, lock có thể đổi chủ ở giữa và bạn gia hạn hộ người khác. Script Lua kiểm token rồi mới `PEXPIRE` thì không bị.

## 3. Job treo làm watchdog giữ lock mãi

Watchdog chỉ biết process còn sống. Job kẹt ở một lời gọi mạng không timeout, hoặc code quên `unlock()`, thì lock vẫn được gia hạn và worker khác chờ mãi. Vì vậy job phải có thời hạn tối đa, việc quá dài thì chia thành nhiều lô.

Nếu dữ liệu nằm trong một DB, `FOR UPDATE` hoặc cột `version` thường đủ và khỏi cần gia hạn gì.

## Câu hỏi nối tiếp

- **Redlock có thay watchdog?** Không. Redlock giảm rủi ro mất lock khi failover, không gia hạn hộ và không chống pause.
- **Gia hạn mỗi giây được không?** Được nhưng tốn tải Redis; thường gia hạn sau mỗi 1/3 TTL.
- **Bẫy:** GC pause dừng luôn cả thread watchdog, nên lock vẫn hết hạn và hai worker ghi chồng. Chặn bằng [fencing token](https://steelreed.com/interview/caching-redis/redis-lock-fencing-token/).
