---
title: "Thiết kế rate limiter phân tán bằng Redis cho API gateway hàng trăm nghìn request/giây thế nào?"
level: senior
access: pro
order: 200
tags: [rate-limiting, redis, system-design]
posts: [rate-limiting-thuat-toan-va-redis]
related: [rate-limiting-algorithms, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Trả lời ngắn

Đặt trạng thái limit trong Redis và cập nhật bằng một Lua script atomic (token bucket hoặc sliding window counter), không dùng `GET` rồi `SET` vì hai gateway đọc cùng giá trị sẽ cùng cho qua. Shard theo khoá limit trên Redis Cluster, đặt timeout rất ngắn và quyết định fail-open hay fail-closed khi Redis lỗi. Ở quy mô lớn hoặc nhiều region, kết hợp đếm cục bộ ở từng gateway với đồng bộ định kỳ để Redis không nằm trên đường nóng của mọi request.

## Giải thích sâu

### Atomic bằng Lua (token bucket)

```lua
local cap, rate, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local b = redis.call('HMGET', KEYS[1], 't', 'ts')
local t = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
t = math.min(cap, t + (now - ts) * rate / 1000)
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000))
return ok and 1 or 0
```

Nên lấy `now` từ `redis.call('TIME')` hoặc chấp nhận lệch đồng hồ nhỏ giữa gateway.

### 200K request/s

Một node Redis xử lý khoảng 100K+ lệnh Lua nhỏ/giây, nên cần cluster nhiều shard; key theo `rl:{apiKey}` phân tán tốt. Giảm tải: pipeline, kết nối giữ sẵn, và với tenant cực lớn thì cấp "lô token" cho mỗi gateway (mỗi lần xin 100 token) thay vì hỏi từng request.

### Khi Redis chậm làm tăng p99

Timeout 5–10 ms; quá hạn thì fail-open cho API thường (bảo vệ trải nghiệm) và fail-closed cho endpoint nhạy cảm (login, OTP). Thêm circuit breaker, và một limiter cục bộ (Bucket4j/Guava) làm lưới dự phòng với giới hạn ≈ tổng / số gateway.

### Nhiều region

Gọi Redis xuyên region thêm 50–150 ms là không chấp nhận được. Mỗi region giữ limit riêng (chia quota theo tỉ lệ traffic) và đồng bộ bất đồng bộ; chấp nhận vượt nhẹ trong vài giây.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi lại: limit để bảo vệ hệ thống hay để tính tiền? Tính tiền cần chính xác hơn và nên đếm bền.
- Ý Senior: rate limiter không được thành điểm chết đơn lẻ; độ chính xác tuyệt đối thường không đáng giá bằng độ sẵn sàng.
- Trả 429 kèm `Retry-After`, log tenant bị chặn để điều chỉnh quota.
- **Hiểu lầm thường gặp:** `INCR` rồi `EXPIRE` ở hai lệnh là đủ. Crash giữa hai lệnh để lại counter không bao giờ hết hạn.
