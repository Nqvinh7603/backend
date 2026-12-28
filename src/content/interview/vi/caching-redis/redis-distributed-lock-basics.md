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

Lấy lock bằng một lệnh `SET key token NX PX 30000`: token ngẫu nhiên, luôn có TTL. Nhả bằng Lua script, chỉ xoá khi token đúng là của mình.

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

## 1. Lấy lock bằng `SET NX PX` kèm token

Hai instance cùng chạy đoạn code này để xử lý đơn 42. `setIfAbsent` là `SET ... NX PX`, nên chỉ instance tới trước nhận `true`, instance kia ném lỗi.

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); } finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
```

TTL 30 giây để instance giữ lock chết thì lock tự mất. Tách thành `SETNX` rồi `EXPIRE` mà app chết đúng giữa hai lệnh thì key nằm đó mãi, không ai lấy được lock.

## 2. Nhả lock bằng Lua script so token

A chạy 40 giây, lock có TTL 30 giây. Tới giây 30 key hết hạn, B lấy được lock. Giây 40 A gọi `DEL`, xoá luôn lock của B, C lại vào được. Redis không nhớ ai tạo key nên không cản A.

Vì vậy key phải chứa token của người giữ, lúc nhả phải so trước. So và xoá nằm trong một script Lua để không lệnh nào chen vào giữa. Tách `GET` rồi `DEL` ở phía app thì vẫn dính lỗi cũ.

## 3. Tránh deadlock khi khoá nhiều đơn

Sắp id tăng dần rồi lấy lock theo thứ tự đó. Nếu một bên lấy 42 rồi 43, bên kia lấy 43 rồi 42, hai bên sẽ chờ nhau. Đặt thời gian chờ tối đa, lấy không đủ thì nhả hết lock đã có.

## Câu hỏi nối tiếp

- **Việc chạy lâu hơn TTL?** Gia hạn tự động (watchdog của Redisson) kèm fencing token.
- **Không lấy được lock thì làm gì?** Thử lại có giãn cách, hoặc trả 409.
- **Bẫy:** Có TTL và token rồi vẫn chưa chắc an toàn. GC pause hay mạng chậm có thể khiến hai process cùng tin mình đang giữ lock.
