---
title: "Hot key, big key và lệnh chậm làm tăng p99 của Redis: bạn phát hiện và xử lý thế nào?"
level: senior
access: pro
order: 520
subtopic: redis-ops
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
---

## Trả lời ngắn

Redis chạy lệnh **trên một luồng**, nên **bất cứ thứ gì chiếm luồng lâu** đều làm p99 của **mọi client** tăng: lệnh O(N) như `KEYS *`, `HGETALL` trên big key, `DEL` key hàng triệu phần tử, fork khi BGSAVE, swap. **Hot key** dồn tải vào **một node**, nên thêm node không giúp. Cách chữa: cấm lệnh O(N), chia nhỏ big key, xoá bằng `UNLINK`, đỡ hot key bằng local cache hoặc nhân bản key.

## 1. Lệnh chậm là gì và tìm ở đâu?

- **`KEYS *`** duyệt cả keyspace: vài chục triệu key là chặn hàng giây. Thay bằng `SCAN 0 MATCH user:* COUNT 1000` (lặp theo cursor, có thể trả trùng nên client phải dedup).
- **Chặn lệnh nguy hiểm** bằng `rename-command` hoặc ACL: `KEYS`, `FLUSHALL`.
- **Tìm thủ phạm**: `SLOWLOG GET`, `LATENCY DOCTOR`, `INFO commandstats`.

## 2. Big key gây gì và xử lý ra sao?

Ví dụ: hash 5 triệu field, list vài trăm MB, string trên 10 MB.

| Gây ra | Xử lý |
|---|---|
| Lệnh đọc toàn bộ chậm, băng thông vọt | Chia theo bucket: `user:{id}:events:{yyyymmdd}` |
| Xoá chặn luồng | `UNLINK`, bật `lazyfree-lazy-eviction`, `lazyfree-lazy-expire` |
| Migrate slot treo, replication lag | Đọc từng phần bằng `HSCAN` |

Phát hiện bằng `redis-cli --bigkeys` / `--memkeys` hoặc phân tích file RDB.

## 3. Hot key xử lý thế nào?

Một key nhận 200K QPS nằm trên **một slot, một node, một core**.

- **L1 local cache** vài giây ở app: hiệu quả nhất.
- **Nhân bản** thành `key#0..key#N` rải trên nhiều slot, đọc ngẫu nhiên.
- **Đọc từ replica**.

Phát hiện bằng `redis-cli --hotkeys` (cần policy LFU) hoặc thống kê phía client.

## 4. Nguyên nhân hạ tầng?

- **Swap**: đặt `maxmemory` dưới RAM, tắt swap.
- **Transparent Huge Pages** làm fork chậm.
- **AOF fsync** trên đĩa chậm; **noisy neighbor** trên VM.

## Tóm tắt

- Một luồng: lệnh chậm làm chậm mọi người.
- Thay `KEYS` bằng `SCAN`; chặn lệnh nguy hiểm.
- Big key: chia bucket, `UNLINK`, đọc từng phần.
- Hot key: L1 local, nhân bản key, đọc replica.
- Điều tra: client timeout → `SLOWLOG` → `INFO` (memory, fork, CPU) → mạng.

## Câu hỏi nối tiếp

- **Redis dùng cho rate limiter làm tăng p99 API?** Timeout ngắn + fail-open, hoặc đếm cục bộ rồi đồng bộ định kỳ.
- **Phòng big key từ đầu thế nào?** Quy ước kích thước (ví dụ ≤ 10 KB, ≤ 5.000 phần tử) và kiểm trong review.
- **Bẫy:** "Redis Cluster tự giải quyết hot key." Cluster chia key, không chia một key.
