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

Giữ số token trong Redis, trừ bằng một Lua script atomic, timeout rất ngắn. Chọn trước chặn hay cho qua khi Redis lỗi.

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

## 1. `GET` rồi `SET` cho lọt request khi có hai gateway

Khách còn đúng 1 token. Gateway 1 `GET` ra 1, gateway 2 cũng `GET` ra 1 trước khi bên kia kịp ghi. Cả hai cho request đi qua rồi cùng `SET` về 0, vậy là lọt thừa một request. Lua chạy trọn trên Redis nên không lệnh nào chen vào giữa lúc đọc và lúc trừ:

```lua
local t = tonumber(redis.call('HGET', KEYS[1], 't')) or tonumber(ARGV[1])
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t)
return ok and 1 or 0
```

Script này mới chỉ trừ. Bản đầy đủ nạp lại token theo thời gian trôi qua (token bucket) và đặt TTL để key của khách ngừng gọi tự mất.

## 2. Chia tải 200 nghìn request/giây

Dùng Redis Cluster với key `rl:{apiKey}` để các khách nằm rải trên nhiều node. Gateway giữ sẵn kết nối và gom lệnh bằng pipeline.

Một khách cực lớn vẫn dồn vào một node. Với khách đó, mỗi gateway xin một lô 100 token rồi tự trừ trong bộ nhớ, nên 100 request chỉ hỏi Redis một lần. Đổi lại, gateway chết thì mất phần token chưa dùng.

## 3. Mỗi region giữ quota riêng

Gọi Redis xuyên region thêm 50–150 ms vào mọi request, quá chậm cho một bước kiểm tra. Chia quota cho từng region theo tỉ lệ traffic, và chấp nhận có lúc vượt nhẹ vài giây.

## Câu hỏi nối tiếp

- **Limit để bảo vệ hệ thống hay để tính tiền?** Tính tiền cần chính xác hơn và nên đếm bền.
- **Bị chặn trả gì?** 429 kèm `Retry-After`, log khách bị chặn để chỉnh quota.
- **Bẫy:** Gọi `INCR` rồi `EXPIRE` thành hai lệnh rời. Process chết ở giữa thì counter không bao giờ hết hạn, và khách bị chặn mãi.
