---
title: "Pipeline, MULTI/EXEC và Lua script trong Redis khác nhau thế nào?"
level: mid
access: free
order: 260
subtopic: redis-core
tags: [redis, pipeline, lua, atomicity]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [why-redis-single-threaded-fast, redis-distributed-rate-limiter, redis-distributed-lock-basics]
quiz:
  question: "Cần trừ tồn kho mà không để âm: đọc số lượng, đủ thì mới trừ. Cách nào atomic và không phải retry khi tranh chấp?"
  options:
    - "Pipeline `GET` rồi `DECRBY` trong một lượt"
    - "Lua script đọc, so sánh rồi trừ ngay trên server"
    - "`MULTI`, `GET`, kiểm tra ở app, `DECRBY`, rồi `EXEC`"
    - "Hai lệnh riêng `GET` rồi `DECRBY`, vì Redis đơn luồng"
  answer: 1
  why: "Lua chạy atomic trên server và rẽ nhánh được theo kết quả đọc. Trong `MULTI`, `GET` chỉ được xếp hàng, kết quả có sau `EXEC` nên app không quyết định giữa chừng được; pipeline thì không atomic."
---

## Trả lời ngắn

**Pipeline** chỉ **giảm round-trip mạng**, không atomic. **`MULTI/EXEC`** chạy một khối lệnh **không bị xen** nhưng **không rollback**. **Lua script** chạy **atomic trên server** và **rẽ nhánh được** theo kết quả đọc.

```mermaid
flowchart TD
  Q{"Cần gì?"} -->|"chỉ giảm round-trip"| P["Pipeline"]
  Q -->|"khối lệnh không bị xen"| M["MULTI/EXEC"]
  Q -->|"đọc rồi quyết định ghi"| L["Lua script"]
  M -->|"cần điều kiện"| W["WATCH, retry khi đổi"]
```

**3 ý phải nói:**

1. **Pipeline** gửi nhiều lệnh một lượt, **không atomic**; **MULTI/EXEC** không đọc được kết quả giữa chừng, lệnh lỗi **không rollback**.
2. **`WATCH`** là optimistic lock: tranh chấp cao thì **retry liên tục**, nên Lua thường tốt hơn.
3. **Lua** cho "đọc rồi quyết định ghi"; giữ script **ngắn** vì nó chặn cả instance; trên Cluster mọi key phải **cùng slot**.

## 1. Ba cách khác nhau thế nào?

| Tiêu chí | Pipeline | MULTI/EXEC | Lua (`EVAL`/`FCALL`) |
|---|---|---|---|
| Giảm RTT | Có | Có (nếu kèm pipeline) | Có, một lệnh |
| Atomic | Không | Có | Có |
| Logic có điều kiện | Không | Chỉ qua `WATCH` | Có |
| Một lệnh lỗi | Lệnh khác vẫn chạy | Lệnh khác vẫn chạy, không rollback | Dừng tại lỗi, phần đã ghi vẫn giữ |

## 2. `WATCH` dùng làm gì?

`WATCH key` + `MULTI/EXEC` là **optimistic lock**: key bị đổi trước `EXEC` thì transaction trả null, client phải retry. **Tranh chấp cao thì retry liên tục**, nên Lua thường tốt hơn.

## 3. Ví dụ Lua trừ tồn kho không âm?

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- không đủ hàng
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- trừ atomic
```

## 4. Dùng Lua cần lưu ý gì?

- **Script lâu chặn cả instance**: giữ ngắn, không lặp trên tập lớn.
- **Redis Cluster**: mọi key của script phải **cùng slot** (hash tag `{order:42}`).
- **Truyền key qua `KEYS`**, không ghép chuỗi.
- **Redis 7 Functions** (`FUNCTION LOAD`, `FCALL`): quản lý script như thư viện, bền qua restart.

## Câu hỏi nối tiếp

- **Pipeline giúp bao nhiêu?** 1.000 lệnh từ 1.000 RTT xuống vài RTT; dùng cho bulk load, không dùng khi cần atomic.
- **Redis transaction có rollback không?** Không: lỗi cú pháp thì cả khối bị huỷ, lỗi runtime thì chỉ lệnh đó lỗi.
- **Script chạy quá lâu thì sao?** `lua-time-limit`/`busy-reply-threshold` chỉ làm Redis trả BUSY, không tự giết script đã ghi dữ liệu.
- **Bẫy:** "Pipeline là transaction." Lệnh của client khác vẫn có thể xen giữa các lệnh trong pipeline.
