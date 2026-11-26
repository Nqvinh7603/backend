---
title: "Hot key, big key và lệnh chậm làm tăng p99 của Redis: bạn phát hiện và xử lý thế nào?"
level: senior
access: pro
order: 170
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
---

## Trả lời ngắn

Vì Redis thực thi lệnh trên một luồng, bất cứ thứ gì chiếm luồng lâu đều làm p99 của mọi client tăng: lệnh O(N) như `KEYS *`, `HGETALL` trên big key, `DEL` key hàng triệu phần tử, fork khi BGSAVE, swap. Hot key thì dồn tải vào một node nên thêm node trong cluster không giúp. Cách chữa: cấm lệnh O(N), chia nhỏ big key, xoá bằng `UNLINK`, và đỡ hot key bằng local cache hoặc nhân bản key.

## Giải thích sâu

### Lệnh chậm

- `KEYS *` duyệt toàn bộ keyspace, vài chục triệu key là chặn hàng giây. Thay bằng `SCAN 0 MATCH user:* COUNT 1000` (lặp theo cursor, có thể trả trùng nên client phải dedup). Dùng `rename-command` hoặc ACL để chặn `KEYS`, `FLUSHALL`.
- Tìm thủ phạm: `SLOWLOG GET`, `LATENCY DOCTOR`, `INFO commandstats`.

### Big key

Ví dụ hash 5 triệu field, list vài trăm MB, string > 10 MB. Gây: lệnh đọc toàn bộ chậm, băng thông mạng tăng vọt, xoá chặn luồng, migrate slot treo, replication lag. Phát hiện bằng `redis-cli --bigkeys` / `--memkeys` hoặc phân tích file RDB. Xử lý: chia theo bucket (`user:{id}:events:{yyyymmdd}`), đọc từng phần bằng `HSCAN`, xoá bằng `UNLINK` và bật `lazyfree-lazy-eviction`, `lazyfree-lazy-expire`.

### Hot key

Một key nhận 200K QPS nằm trên một slot, một node, một core. Thêm node không chia nhỏ được key. Cách làm: L1 local cache vài giây ở app (hiệu quả nhất), nhân bản thành `key#0..key#N` rải trên nhiều slot và đọc ngẫu nhiên, đọc từ replica. Phát hiện bằng `redis-cli --hotkeys` (cần policy LFU) hoặc thống kê phía client.

### Nguyên nhân hạ tầng

Swap (đặt `maxmemory` dưới RAM, tắt swap), Transparent Huge Pages làm fork chậm, AOF fsync trên đĩa chậm, noisy neighbor trên VM.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trình bày theo thứ tự điều tra: client timeout → `SLOWLOG` → `INFO` (memory, fork, CPU) → mạng.
- Nếu Redis dùng cho rate limiter mà làm tăng p99 API: timeout ngắn và fail-open, hoặc đếm cục bộ rồi đồng bộ định kỳ.
- Ý Senior: đặt quy ước kích thước key (ví dụ ≤ 10 KB, ≤ 5000 phần tử) và kiểm tra trong review.
- **Hiểu lầm thường gặp:** Redis Cluster tự giải quyết hot key. Cluster chia key, không chia một key.
