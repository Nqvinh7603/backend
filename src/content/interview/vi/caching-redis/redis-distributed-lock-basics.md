---
title: "Cài distributed lock bằng Redis thế nào cho đúng ở mức cơ bản?"
level: mid
access: pro
order: 410
subtopic: redis-patterns
tags: [distributed-lock, redis]
posts: [redis-distributed-lock-review]
related: [redis-lock-fencing-token, redis-pipeline-transaction-lua]
quiz:
  question: "A lấy lock bằng `SET lock:x tokenA NX PX 30000` nhưng chạy 40 giây, rồi nhả bằng `DEL lock:x`. Lúc đó B đang giữ lock. Chuyện gì xảy ra?"
  options:
    - "A xoá nhầm lock của B; phải nhả bằng Lua so token trước khi xoá"
    - "Redis từ chối `DEL` vì key không phải do A tạo"
    - "Không sao, vì `NX` bảo đảm chỉ một process giữ lock"
    - "Không xảy ra, vì `PX` tự gia hạn lock khi A còn chạy"
  answer: 0
  why: "Lock của A đã hết TTL, key giờ là của B, và `DEL` không kiểm tra ai sở hữu. Lua script chỉ xoá khi giá trị bằng token của mình; `PX` chỉ đặt TTL, không tự gia hạn."
  wrong:
    - "Redis không ghi nhớ ai tạo key. `DEL` xoá bất kỳ key nào còn tồn tại."
    - "`NX` chỉ kiểm lúc đặt key. Sau 30 giây key hết hạn, B lấy được lock trong khi A vẫn chạy."
    - "`PX` chỉ đặt TTL một lần. Muốn gia hạn phải tự chạy watchdog gọi lại `PEXPIRE`."
---

## Trả lời ngắn

Lấy lock bằng **một lệnh** `SET key token NX PX 30000`, token ngẫu nhiên, luôn có TTL. Nhả bằng **Lua chỉ xoá khi token khớp**.

```mermaid
flowchart TD
  A["SET key token NX PX"] -->|"OK"| B["Làm việc"]
  A -->|"nil"| X["Người khác đang giữ"]
  B --> C{"Lua: token khớp?"}
  C -->|"khớp"| D["DEL lock"]
  C -->|"không khớp"| E["Không xoá gì"]
```

**3 ý phải nói:**

1. Một lệnh `SET NX PX`, không tách `SETNX` và `EXPIRE`.
2. Nhả lock phải so token.
3. Lock Redis không đảm bảo đúng tuyệt đối.

## 1. Viết lấy và nhả lock thế nào?

Giống chìa khoá phòng họp có ghi tên người mượn: trả chìa thì kiểm tra đúng tên mình mới trả.

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); } finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
```

## 2. Review hay bắt lỗi gì?

| Lỗi | Hậu quả |
|---|---|
| `SETNX` rồi `EXPIRE` tách rời | crash giữa hai lệnh: lock vĩnh viễn |
| `DEL` không kiểm token | A hết hạn, B lấy lock, A xoá lock của B |
| `GET` rồi `DEL` ở client | không atomic, cùng lỗi trên |

## 3. Lấy nhiều lock cùng lúc thế nào?

Luôn lấy theo **thứ tự cố định** (sort theo id) để tránh deadlock, có thời gian chờ tối đa, lấy thiếu thì nhả hết.

## Câu hỏi nối tiếp

- **Việc chạy lâu hơn TTL?** Gia hạn tự động (watchdog của Redisson) kèm fencing token.
- **Không lấy được lock thì làm gì?** Thử lại có giãn cách, hoặc trả 409.
- **Bẫy:** "Có TTL là an toàn." GC pause hay mạng chậm có thể khiến hai process cùng tin mình đang giữ lock.
