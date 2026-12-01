---
title: "Vì sao Redis đơn luồng mà vẫn nhanh, và Redis 6+ còn đơn luồng không?"
level: junior
access: free
order: 220
subtopic: redis-core
tags: [redis, performance, threading]
posts: [redis-ben-trong-vi-sao-nhanh, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [redis-use-cases-data-structures, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
quiz:
  question: "Redis chạy lệnh trên một luồng. Code app làm `GET stock`, trừ 1 trong Java, rồi `SET stock`. Có race condition không?"
  options:
    - "Không, vì Redis đơn luồng nên mọi thao tác đều tuần tự"
    - "Có, vì lệnh của client khác chen vào được giữa `GET` và `SET`"
    - "Không, vì từ Redis 6 I/O threads tự khoá key đang đọc"
    - "Có, vì hai lệnh có thể chạy song song trên hai luồng"
  answer: 1
  why: "Mỗi lệnh atomic, nhưng đọc, tính ở app rồi ghi là hai lệnh nên lệnh khác xen vào được. Lệnh vẫn chạy tuần tự trên một luồng; dùng `DECR`, Lua hoặc `WATCH`/`MULTI`."
---

## Trả lời ngắn

Redis nhanh vì **dữ liệu nằm trong RAM**, **cấu trúc dữ liệu tối ưu**, và **một event loop** (epoll) phục vụ hàng nghìn kết nối **không tốn lock hay context switch**. Từ Redis 6, socket I/O có thể đa luồng, nhưng **lệnh vẫn chạy tuần tự trên một luồng chính**.

```mermaid
flowchart TD
  C["Hàng nghìn kết nối"] --> IO["I/O threads, Redis 6+"]
  IO --> E["Một luồng chạy lệnh"]
  E --> RAM["Dữ liệu trong RAM"]
  E -->|"việc nặng"| BG["Nền: lazy free, BGSAVE"]
```

**3 ý phải nói:**

1. Chạy lệnh tốn **micro giây**, round-trip mạng 0,1–1 ms: **nút thắt là mạng**, một instance dễ đạt **100K+ ops/giây**.
2. **Mỗi lệnh atomic**, nhưng chuỗi `GET` → tính ở app → `SET` thì **không**: dùng `DECR`, Lua hoặc `WATCH`/`MULTI`.
3. **Một lệnh chậm chặn tất cả** (`KEYS *`, `DEL` big key): dùng `UNLINK`, lazy free.

## 1. Thời gian một request nằm ở đâu?

| Phần | Thời gian |
|---|---|
| Chạy lệnh `GET` trên CPU | Cỡ micro giây |
| Round-trip mạng | 0,1–1 ms |

Vì vậy một instance đơn luồng dễ đạt **100K+ ops/giây**, và hơn nữa nếu dùng pipeline.

## 2. Đơn luồng có lợi gì?

**Mỗi lệnh là atomic**, không cần lock bên trong. `INCR`, `SET NX`, một `MULTI/EXEC` hay một Lua script chạy trọn vẹn **không bị xen ngang**.

## 3. Vậy app hết race condition chưa?

**Chưa.** Chuỗi `GET` → tính ở app → `SET` gồm **nhiều lệnh**, client khác chen vào giữa được:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // mất một lần trừ
```

Sửa bằng lệnh atomic (`DECR`, `HINCRBY`), Lua script, hoặc `WATCH`/`MULTI` (optimistic lock).

## 4. Mặt trái của đơn luồng là gì?

**Một lệnh chậm chặn tất cả**: `KEYS *`, `HGETALL` trên hash triệu field, `DEL` big key, Lua chạy lâu đều làm p99 mọi client tăng vọt. Các phần giảm tải khỏi luồng chính:

- **`UNLINK`, lazy free** (Redis 4+): giải phóng bộ nhớ ở background thread.
- **`io-threads`** (Redis 6+) cho network I/O; Redis 8 viết lại cơ chế này, lệnh vẫn chạy trên một luồng.
- **Persistence** (BGSAVE, AOF rewrite) chạy ở process con.

## Câu hỏi nối tiếp

- **Tận dụng nhiều core thế nào?** Chạy nhiều instance hoặc Redis Cluster; hoặc cân nhắc KeyDB/Dragonfly.
- **CPU 100% trên một core nghĩa là gì?** Cần shard, không phải mua máy nhiều core hơn.
- **Bẫy:** "Redis đơn luồng nên app không bao giờ có race condition." Race xảy ra **giữa** các lệnh, không phải bên trong một lệnh.
