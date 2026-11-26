---
title: "Pipeline, MULTI/EXEC và Lua script trong Redis khác nhau thế nào?"
level: mid
access: free
order: 90
tags: [redis, pipeline, lua, atomicity]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [why-redis-single-threaded-fast, redis-distributed-rate-limiter, redis-distributed-lock-basics]
---

## Trả lời ngắn

Pipeline chỉ là tối ưu mạng: gửi nhiều lệnh một lượt để giảm round-trip, không có tính atomic. `MULTI/EXEC` xếp lệnh vào hàng đợi rồi chạy liền một khối không bị xen, nhưng không đọc được kết quả giữa chừng và không rollback. Lua script chạy atomic trên server và có thể rẽ nhánh theo kết quả đọc, nên là lựa chọn cho logic kiểu "đọc rồi quyết định ghi".

## Giải thích sâu

| | Pipeline | MULTI/EXEC | Lua (`EVAL`/`FCALL`) |
|---|---|---|---|
| Giảm RTT | Có | Có (nếu kèm pipeline) | Có, một lệnh |
| Atomic | Không | Có | Có |
| Logic có điều kiện | Không | Chỉ qua `WATCH` (optimistic) | Có |
| Lỗi một lệnh | Các lệnh khác vẫn chạy | Các lệnh khác vẫn chạy, không rollback | Dừng tại lỗi, phần đã ghi vẫn giữ |

`WATCH key` + `MULTI/EXEC` là optimistic lock: nếu key bị đổi trước `EXEC`, transaction trả về null và client phải retry. Khi tranh chấp cao thì retry liên tục, nên Lua thường tốt hơn.

Ví dụ trừ tồn kho không âm:

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end
return redis.call('DECRBY', KEYS[1], ARGV[1])
```

Lưu ý với Lua: script chạy lâu chặn toàn bộ instance (giữ script ngắn, không lặp trên tập lớn); trong Redis Cluster mọi key của script phải cùng slot (dùng hash tag `{order:42}`); truyền key qua `KEYS`, không ghép chuỗi. Redis 7 có Functions (`FUNCTION LOAD`, `FCALL`) để quản lý script như thư viện, bền qua restart.

## Mẹo trả lời / Câu hỏi nối tiếp

- Pipeline giảm 1000 lệnh từ 1000 RTT xuống vài RTT; dùng cho bulk load, không dùng khi cần atomic.
- Hỏi tiếp: Redis transaction có rollback không? Không, lỗi cú pháp thì cả khối bị huỷ, lỗi runtime thì chỉ lệnh đó lỗi.
- Ý Senior: `lua-time-limit`/`busy-reply-threshold` chỉ báo BUSY, không tự giết script đã ghi dữ liệu.
- **Hiểu lầm thường gặp:** pipeline là transaction. Lệnh của client khác vẫn có thể xen giữa các lệnh trong pipeline.
