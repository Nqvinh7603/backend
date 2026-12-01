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
---

## Trả lời ngắn

Lấy lock bằng **một lệnh atomic** `SET lock:res <token> NX PX 30000`, **token ngẫu nhiên** mỗi lần lấy và **luôn có TTL**. Nhả lock bằng **Lua script chỉ xoá khi token khớp**; ở Java có thể dùng **Redisson**.

```mermaid
flowchart TD
  A["SET key token NX PX"] -->|"OK"| B["Làm việc"]
  A -->|"nil"| X["Người khác đang giữ"]
  B --> C{"Lua: token khớp?"}
  C -->|"khớp"| D["DEL lock"]
  C -->|"không khớp"| E["Không xoá gì"]
```

**3 ý phải nói:**

1. **Một lệnh `SET NX PX`**, không `SETNX` rồi `EXPIRE`: crash giữa hai lệnh là lock vĩnh viễn; TTL để lock tự nhả khi process chết.
2. **Token ngẫu nhiên + Lua so token** khi nhả, nếu không A hết TTL rồi **xoá nhầm lock của B**.
3. Nhiều lock: lấy theo **thứ tự cố định**, có timeout, thiếu thì nhả hết; lock Redis là lock **"hiệu quả"**, không đúng đắn tuyệt đối.

## 1. Viết lấy và nhả lock thế nào?

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); }
finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// UNLOCK_SCRIPT:
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end
```

## 2. Review hay bắt lỗi gì?

| Lỗi | Hậu quả |
|---|---|
| `SETNX` rồi `EXPIRE` tách rời | Crash giữa hai lệnh: lock vĩnh viễn |
| `DEL` không kiểm token | A hết TTL, B lấy lock, A xong việc xoá lock của B |
| `GET` rồi `DEL` ở client | Không atomic, cùng vấn đề trên |
| `catch (Exception e) { return false; }` quanh lệnh lấy lock | Timeout mạng có thể xảy ra **sau khi** Redis đã set key: báo "không lấy được" là sai nghĩa, lock treo tới hết TTL |

Với lỗi cuối: phân biệt **"người khác đang giữ"** với **"không rõ"**, log lỗi, cân nhắc xoá theo token.

## 3. Lấy nhiều lock cùng lúc thế nào?

- **Luôn lấy theo thứ tự cố định** (ví dụ sort theo id) để tránh deadlock.
- Đặt **timeout chờ**, lấy thiếu thì **nhả hết**.
- Redisson có `MultiLock`. Trên Redis Cluster, nhiều key không cùng slot nên không làm atomic bằng một lệnh.

## Câu hỏi nối tiếp

- **Việc chạy lâu hơn TTL thì sao?** Watchdog gia hạn (Redisson gia hạn mỗi 10 giây khi không đặt lease time), kèm fencing token.
- **Không lấy được lock thì làm gì?** Nói rõ thời gian chờ và hành vi: retry có backoff hay trả 409.
- **Bẫy:** "Có TTL là an toàn." GC pause hoặc mạng chậm có thể khiến hai process cùng tin mình giữ lock.
