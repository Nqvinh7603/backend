---
title: "Vì sao Redis đơn luồng mà vẫn nhanh, và Redis 6+ còn đơn luồng không?"
level: junior
access: free
order: 320
subtopic: redis-core
tags: [redis, performance, threading]
posts: [redis-ben-trong-vi-sao-nhanh, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [redis-use-cases-data-structures, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Trả lời ngắn

Redis nhanh vì **dữ liệu nằm trong RAM**, **cấu trúc dữ liệu được tối ưu**, và **một event loop** dùng I/O multiplexing (epoll) phục vụ hàng nghìn kết nối mà **không tốn lock hay context switch**. Nút thắt thường là **mạng**, không phải CPU. Từ Redis 6, đọc/ghi socket có thể chạy trên nhiều I/O thread, nhưng **lệnh vẫn thực thi tuần tự trên một luồng chính**.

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

## Tóm tắt

- Nhanh nhờ RAM, cấu trúc dữ liệu tốt, event loop không lock.
- Nút thắt thường là mạng.
- Mỗi lệnh atomic; chuỗi lệnh thì không.
- Lệnh chậm chặn mọi client.
- "Đơn luồng" là ở tầng thực thi lệnh; vẫn có thread nền.

## Câu hỏi nối tiếp

- **Tận dụng nhiều core thế nào?** Chạy nhiều instance hoặc Redis Cluster; hoặc cân nhắc KeyDB/Dragonfly.
- **CPU 100% trên một core nghĩa là gì?** Cần shard, không phải mua máy nhiều core hơn.
- **Bẫy:** "Redis đơn luồng nên app không bao giờ có race condition." Race xảy ra **giữa** các lệnh, không phải bên trong một lệnh.
