---
title: "Thiết kế rate limiter phân tán bằng Redis cho API gateway hàng trăm nghìn request/giây thế nào?"
level: senior
access: max
order: 460
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "Pipeline chỉ gộp round-trip, không atomic. Và `SET` cần kết quả của `GET`, nên không gửi chung một lượt được."
    - "Replica trễ hơn master nên số token đọc được còn cũ hơn. Đọc và ghi vẫn là hai bước rời nhau."
    - "Timeout chỉ là thời gian client chịu chờ. Nó không ngăn lệnh của gateway kia chen vào giữa `GET` và `SET`."
---

## Trả lời ngắn

Giữ trạng thái limit trong **Redis**, cập nhật bằng **một Lua script atomic**, **timeout rất ngắn**, và chọn trước **chặn hay cho qua** khi Redis lỗi.

```mermaid
flowchart TD
  G["Gateway nhận request"] --> L["Lua atomic trên Redis"]
  L -->|"còn token"| OK["Cho qua"]
  L -->|"hết token"| NO["Từ chối"]
  G -->|"Redis quá 5–10 ms"| F{"Endpoint nhạy cảm?"}
  F -->|"có: chặn"| NO
  F -->|"không: cho qua"| LC["Limiter cục bộ"]
```

**3 ý phải nói:**

1. Không `GET` rồi `SET`; dùng một Lua.
2. Timeout 5–10 ms.
3. Login, OTP thì chặn khi Redis lỗi.

## 1. Vì sao phải dùng Lua?

Giống hai thu ngân cùng nhìn thấy "còn 1 vé" rồi cùng bán: `GET` rồi `SET` để hai gateway cùng cho qua. Lua chạy trọn trên Redis, không lệnh nào chen giữa.

```lua
local t = tonumber(redis.call('HGET', KEYS[1], 't')) or tonumber(ARGV[1])
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t)
return ok and 1 or 0
```

Bản đầy đủ thêm bước nạp lại token theo thời gian trôi qua (token bucket).

## 2. 200 nghìn request/giây thì sao?

- Redis Cluster, chia key theo `rl:{apiKey}`.
- Giữ sẵn kết nối, gom lệnh (pipeline).
- Khách cực lớn: mỗi gateway xin sẵn một lô 100 token thay vì hỏi từng request.

## 3. Nhiều region thì sao?

Gọi Redis xuyên region thêm 50–150 ms, không chấp nhận được. Mỗi region giữ quota riêng theo tỉ lệ traffic, chấp nhận vượt nhẹ vài giây.

## Câu hỏi nối tiếp

- **Limit để bảo vệ hệ thống hay để tính tiền?** Tính tiền cần chính xác hơn và nên đếm bền.
- **Bị chặn trả gì?** 429 kèm `Retry-After`, log khách bị chặn để chỉnh quota.
- **Bẫy:** "`INCR` rồi `EXPIRE` ở hai lệnh là đủ." Crash giữa hai lệnh để lại counter không bao giờ hết hạn.
