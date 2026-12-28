---
title: "Pipeline, MULTI/EXEC và Lua script trong Redis khác nhau thế nào?"
level: mid
access: pro
order: 260
subtopic: redis-core
tier: extended
tags: [redis, pipeline, lua, atomicity]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [why-redis-single-threaded-fast, redis-distributed-rate-limiter, redis-distributed-lock-basics]
quiz:
  question: "Cần trừ tồn kho mà không để âm: đọc số lượng, đủ thì mới trừ. Cách nào atomic và không phải retry khi contention?"
  options:
    - "Pipeline `GET` rồi `DECRBY` trong một lượt"
    - "Lua script đọc, so sánh rồi trừ ngay trên server"
    - "`MULTI`, `GET`, kiểm tra ở app, `DECRBY`, rồi `EXEC`"
    - "Hai lệnh riêng `GET` rồi `DECRBY`, vì Redis đơn luồng"
  answer: 1
  why: "Lua chạy atomic trên server và rẽ nhánh được theo kết quả đọc. Trong `MULTI`, `GET` chỉ được xếp hàng, kết quả có sau `EXEC` nên app không quyết định giữa chừng được; pipeline thì không atomic."
  wrong:
    - "Pipeline gửi cả hai lệnh một lượt, nên `DECRBY` chạy mà chưa biết kết quả `GET`. Nó cũng không atomic."
    - "Trong `MULTI`, `GET` chỉ được xếp hàng và trả kết quả sau `EXEC`. Muốn kiểm ở app phải thêm `WATCH` và retry."
    - "Đơn luồng chỉ làm từng lệnh atomic. Giữa `GET` và `DECRBY`, client khác vẫn trừ được và tồn kho có thể âm."
---

## Trả lời ngắn

Pipeline gửi nhiều lệnh một lượt, không atomic. `MULTI/EXEC` không bị xen nhưng không rollback. Lua atomic và rẽ nhánh được.

```mermaid
flowchart TD
  Q{"Cần gì?"} -->|"giảm round-trip"| P["Pipeline"]
  Q -->|"khối lệnh không bị xen"| M["MULTI/EXEC"]
  Q -->|"đọc rồi quyết định ghi"| L["Lua script"]
```

**3 ý phải nói:**

1. Pipeline không phải transaction.
2. `MULTI/EXEC` không đọc được kết quả giữa chừng.
3. Lua cho "đọc rồi quyết định ghi", giữ thật ngắn.

## 1. Pipeline giảm round-trip khi nạp 1.000 key

Mỗi lượt đi về giữa app và Redis mất 0,5 ms thì `SET` lần lượt 1.000 key tốn 500 ms chỉ để chờ mạng. Pipeline gửi cả loạt rồi nhận kết quả một thể, còn vài lượt. Lệnh của client khác vẫn chen vào giữa được, và một lệnh lỗi thì các lệnh sau vẫn chạy.

## 2. `MULTI/EXEC` chạy liền một khối, không rollback

Các lệnh sau `MULTI` chỉ được xếp hàng, tới `EXEC` mới chạy liền nhau. Vì thế `GET` ở giữa chưa trả về giá trị để app kiểm tra. Một lệnh lỗi lúc chạy thì những lệnh khác vẫn có hiệu lực. Chọn cách này khi đã biết sẵn phải ghi những gì, ví dụ `HSET` kèm `EXPIRE`.

## 3. Trừ tồn kho không âm bằng Lua

Trừ hay không còn tuỳ số đang có, nên việc này cần Lua:

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- không đủ hàng
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- trừ atomic
```

Trong lúc script chạy, cả Redis đứng chờ, nên đừng lặp trên tập lớn. Nếu script lỗi giữa chừng, phần đã ghi vẫn còn. Trên Redis Cluster, mọi key phải truyền qua `KEYS` và nằm cùng slot, thường nhờ hash tag như `{order:42}`.

## Câu hỏi nối tiếp

- **`WATCH` dùng làm gì?** Optimistic lock: key đổi trước `EXEC` thì huỷ, phải thử lại; contention cao thì Lua tốt hơn.
- **Gộp pipeline với `MULTI` được không?** Được, và client thường làm vậy: `MULTI/EXEC` lo phần atomic, pipeline bớt lượt mạng.
- **Bẫy:** Đặt `GET` và `DECRBY` chung một pipeline rồi tưởng đã an toàn. `DECRBY` chạy bất kể `GET` trả về gì, nên tồn kho vẫn âm được.
