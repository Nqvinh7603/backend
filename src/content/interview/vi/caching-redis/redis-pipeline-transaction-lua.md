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

**Pipeline** chỉ gửi nhiều lệnh một lượt, **không atomic**. **`MULTI/EXEC`** chạy khối lệnh không bị xen nhưng **không rollback**. **Lua** chạy atomic và **rẽ nhánh được** theo kết quả đọc.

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

## 1. Ba cách khác nhau thế nào?

Giống gửi nhiều thư trong một phong bì (pipeline), xếp hàng làm liền một mạch (MULTI), hay giao hẳn việc cho nhân viên tự quyết tại chỗ (Lua).

| | Pipeline | MULTI/EXEC | Lua |
|---|---|---|---|
| Atomic | không | có | có |
| Rẽ nhánh theo kết quả | không | chỉ qua `WATCH` | có |
| Một lệnh lỗi | lệnh khác vẫn chạy | không rollback | dừng, phần đã ghi giữ nguyên |

## 2. Trừ tồn kho không âm viết thế nào?

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- không đủ hàng
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- trừ atomic
```

## 3. Dùng Lua cần lưu ý gì?

- Script chạy lâu chặn cả Redis: giữ ngắn, không lặp trên tập lớn.
- Redis Cluster: mọi key trong script phải cùng slot (hash tag `{order:42}`).
- Truyền key qua `KEYS`, không ghép chuỗi.

## Câu hỏi nối tiếp

- **`WATCH` dùng làm gì?** Optimistic lock: key đổi trước `EXEC` thì huỷ, phải thử lại; contention cao thì Lua tốt hơn.
- **Pipeline giúp bao nhiêu?** 1.000 lệnh từ 1.000 lượt mạng xuống vài lượt.
- **Bẫy:** "Pipeline là transaction." Lệnh của client khác vẫn chen vào giữa được.
