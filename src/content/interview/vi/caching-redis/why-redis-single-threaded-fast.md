---
title: "Vì sao Redis đơn luồng mà vẫn nhanh, và Redis 6+ còn đơn luồng không?"
level: junior
access: free
order: 30
tags: [redis, performance, threading]
posts: [redis-ben-trong-vi-sao-nhanh, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [redis-use-cases-data-structures, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Trả lời ngắn

Redis nhanh vì dữ liệu nằm trong RAM, cấu trúc dữ liệu được tối ưu, và một event loop dùng I/O multiplexing (epoll) phục vụ hàng nghìn kết nối mà không tốn chi phí lock hay context switch. Nút thắt thường là mạng, không phải CPU. Từ Redis 6, việc đọc/ghi socket có thể chạy trên nhiều I/O thread, nhưng lệnh vẫn được thực thi tuần tự trên một luồng chính.

## Giải thích sâu

Một lệnh `GET` mất cỡ micro giây trên CPU; phần lớn thời gian của một request là round-trip mạng (0.1–1 ms). Vì vậy một instance đơn luồng dễ đạt 100K+ ops/s, và hơn nữa nếu dùng pipeline.

Đơn luồng mang lại một lợi ích lớn: mỗi lệnh là atomic, không cần lock bên trong. `INCR`, `SET NX`, một `MULTI/EXEC` hay một Lua script chạy trọn vẹn mà không bị xen ngang.

Nhưng atomic theo lệnh không có nghĩa là app hết race condition. Chuỗi `GET` → tính toán ở app → `SET` gồm nhiều lệnh, client khác có thể chen vào giữa:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // mất một lần trừ
```

Cách sửa: dùng lệnh atomic (`DECR`, `HINCRBY`), Lua script, hoặc `WATCH`/`MULTI` (optimistic lock).

Mặt trái của đơn luồng: một lệnh chậm chặn tất cả. `KEYS *`, `HGETALL` trên hash triệu field, `DEL` một big key, Lua script chạy lâu đều làm p99 của mọi client tăng vọt. Redis 4+ có `UNLINK` và lazy free để giải phóng bộ nhớ ở background thread; Redis 6 thêm `io-threads` cho network I/O (Redis 8 viết lại cơ chế này, lệnh vẫn chạy trên một luồng); persistence (BGSAVE, AOF rewrite) chạy ở process con.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói rõ "đơn luồng" là ở tầng thực thi lệnh; Redis vẫn có background thread cho lazy free, fsync AOF, I/O thread.
- Hỏi tiếp: muốn tận dụng nhiều core? Chạy nhiều instance hoặc Redis Cluster; hoặc cân nhắc KeyDB/Dragonfly.
- Ý Senior: CPU 100% trên một core là dấu hiệu cần shard, không phải nâng cấp máy nhiều core hơn.
- **Hiểu lầm thường gặp:** Redis đơn luồng nên app không bao giờ có race condition. Race xảy ra giữa các lệnh, không phải bên trong một lệnh.
