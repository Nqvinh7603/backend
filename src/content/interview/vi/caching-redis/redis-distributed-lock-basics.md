---
title: "Cài distributed lock bằng Redis thế nào cho đúng ở mức cơ bản?"
level: mid
access: pro
order: 120
tags: [distributed-lock, redis]
posts: [redis-distributed-lock-review]
related: [redis-lock-fencing-token, redis-pipeline-transaction-lua]
---

## Trả lời ngắn

Lấy lock bằng một lệnh atomic `SET lock:res <token> NX PX 30000` với token ngẫu nhiên riêng cho mỗi lần lấy, và luôn có TTL để lock tự nhả khi process chết. Nhả lock bằng Lua script chỉ xoá khi token khớp, để không xoá nhầm lock của người khác. Ở Java có thể dùng Redisson thay vì tự viết.

## Giải thích sâu

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue()
    .setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); }
finally {
    redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token);
}
// UNLOCK_SCRIPT:
// if redis.call('GET', KEYS[1]) == ARGV[1]
// then return redis.call('DEL', KEYS[1]) else return 0 end
```

Các lỗi hay gặp khi review:

- `SETNX` rồi `EXPIRE` tách rời: crash giữa hai lệnh là lock vĩnh viễn.
- `DEL` không kiểm tra token: A hết TTL, B lấy lock, A xong việc xoá lock của B.
- `GET` rồi `DEL` ở client: không atomic, cùng vấn đề trên.
- `catch (Exception e) { return false; }` quanh lệnh lấy lock: timeout mạng có thể xảy ra sau khi Redis đã set key. Trả "không lấy được" là sai nghĩa (thực ra có thể đang giữ lock), và lock đó treo đến hết TTL. Nên phân biệt "bị người khác giữ" với "không rõ", log lỗi, và cân nhắc xoá theo token.

Lấy nhiều lock cùng lúc: luôn lấy theo thứ tự cố định (ví dụ sort theo id) để tránh deadlock, đặt timeout chờ, và nhả hết nếu lấy thiếu. Redisson có `MultiLock`. Với Redis Cluster, nhiều key không nằm cùng slot nên không làm atomic được bằng một lệnh.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: việc chạy lâu hơn TTL thì sao? Watchdog gia hạn (Redisson gia hạn mỗi 10s khi không đặt lease time), kèm fencing token.
- Ý Senior: lock Redis là lock "hiệu quả" (tránh làm trùng), không phải lock "đúng đắn" tuyệt đối.
- Nêu rõ thời gian chờ lấy lock và hành vi khi không lấy được (retry có backoff hay trả 409).
- **Hiểu lầm thường gặp:** có TTL là an toàn. GC pause hoặc mạng chậm có thể khiến hai process cùng tin mình giữ lock.
