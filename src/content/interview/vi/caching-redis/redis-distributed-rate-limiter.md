---
title: "Thiết kế rate limiter phân tán bằng Redis cho API gateway hàng trăm nghìn request/giây thế nào?"
level: senior
access: pro
order: 450
subtopic: redis-patterns
tags: [rate-limiting, redis, system-design]
posts: [rate-limiting-thuat-toan-va-redis]
related: [rate-limiting-algorithms, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
quiz:
  question: "Hai gateway cùng `GET rl:key` thấy còn 1 token, rồi mỗi gateway `SET` lại số token đã trừ 1. Cách sửa đúng là gì?"
  options:
    - "Dùng pipeline để gửi `GET` và `SET` trong một round-trip"
    - "Gộp đọc, kiểm tra và trừ vào một Lua script atomic"
    - "Đọc từ replica để giảm tải cho master"
    - "Tăng timeout Redis để hai lệnh không chạy chồng nhau"
  answer: 1
  why: "Lua chạy atomic trên server nên không lệnh nào xen giữa đọc và ghi. Pipeline chỉ giảm round-trip, lệnh của client khác vẫn chen vào được giữa `GET` và `SET`."
---

## Trả lời ngắn

Đặt trạng thái limit trong **Redis**, cập nhật bằng **một Lua script atomic** (token bucket hoặc sliding window counter), **shard theo khoá limit**, **timeout rất ngắn** và chọn **fail-open hay fail-closed** khi Redis lỗi.

```mermaid
flowchart TD
  G["Gateway nhận request"] --> L["Lua atomic trên Redis"]
  L -->|"còn token"| OK["Cho qua"]
  L -->|"hết token"| NO["Từ chối"]
  G -->|"Redis quá 5–10 ms"| F{"Endpoint nhạy cảm?"}
  F -->|"có: fail-closed"| NO
  F -->|"không: fail-open"| LC["Limiter cục bộ"]
```

**3 ý phải nói:**

1. **Không `GET` rồi `SET`**: hai gateway đọc cùng giá trị sẽ cùng cho qua; dùng **một Lua atomic**.
2. 200K req/giây: **Redis Cluster** shard theo `rl:{apiKey}`, pipeline, tenant lớn xin **lô token** thay vì hỏi từng request.
3. **Timeout 5–10 ms**; login/OTP **fail-closed**, API thường fail-open; nhiều region thì **quota riêng mỗi region**.

## 1. Token bucket bằng Lua viết thế nào?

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

`now` nên lấy từ `redis.call('TIME')`, hoặc chấp nhận lệch đồng hồ nhỏ giữa các gateway.

## 2. 200K request/giây thì sao?

Một node Redis xử lý khoảng 100K+ lệnh Lua nhỏ mỗi giây, nên cần **cluster nhiều shard**; key `rl:{apiKey}` phân tán tốt.

- **Pipeline**, giữ sẵn kết nối.
- Tenant cực lớn: cấp **"lô token"** cho mỗi gateway (mỗi lần xin 100 token) thay vì hỏi từng request.

## 3. Redis chậm làm tăng p99 thì sao?

| Biện pháp | Chi tiết |
|---|---|
| Timeout ngắn | 5–10 ms |
| Fail-open | API thường: bảo vệ trải nghiệm |
| Fail-closed | Endpoint nhạy cảm: login, OTP |
| Circuit breaker + limiter cục bộ | Bucket4j/Guava với giới hạn ≈ tổng / số gateway |

## 4. Nhiều region thì sao?

Gọi Redis xuyên region thêm **50–150 ms**: không chấp nhận được. Mỗi region giữ limit riêng (**chia quota theo tỉ lệ traffic**), đồng bộ bất đồng bộ, chấp nhận vượt nhẹ trong vài giây.

## Câu hỏi nối tiếp

- **Limit để bảo vệ hệ thống hay để tính tiền?** Tính tiền cần chính xác hơn và nên đếm bền.
- **Ưu tiên độ chính xác hay độ sẵn sàng?** Rate limiter không được thành điểm chết đơn lẻ; trả 429 kèm `Retry-After`, log tenant bị chặn để chỉnh quota.
- **Bẫy:** "`INCR` rồi `EXPIRE` ở hai lệnh là đủ." Crash giữa hai lệnh để lại counter không bao giờ hết hạn.
