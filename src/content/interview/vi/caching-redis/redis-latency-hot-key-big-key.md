---
title: "Hot key, big key và lệnh chậm làm tăng p99 của Redis: bạn phát hiện và xử lý thế nào?"
level: senior
access: pro
order: 520
subtopic: redis-ops
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
quiz:
  question: "Redis Cluster 6 master, p99 tăng vì một key bị đọc 200K lần/giây và chỉ một node quá tải. Thêm master có giải quyết được không?"
  options:
    - "Có, vì tải được chia đều cho node mới"
    - "Có, vì Cluster tự tách key nóng ra nhiều slot"
    - "Không, vì một key luôn nằm trên một slot, một node"
    - "Có, sau khi resharding chuyển key nóng sang node mới"
  answer: 2
  why: "Slot tính từ tên key nên mọi lần đọc key đó đều về một node; resharding chỉ dời vấn đề sang node khác. Chữa bằng L1 local cache vài giây, nhân bản key hoặc đọc replica."
---

## Trả lời ngắn

Redis chạy lệnh **trên một luồng**, nên **bất cứ thứ gì chiếm luồng lâu** (lệnh O(N), big key, fork, swap) làm p99 của **mọi client** tăng. **Hot key** dồn tải vào **một node**, nên thêm node không giúp.

```mermaid
flowchart TD
  T["p99 tăng, client timeout"] --> S["SLOWLOG, LATENCY DOCTOR"]
  S -->|"lệnh O(N), big key"| K["SCAN, UNLINK, chia bucket"]
  T -->|"một node quá tải"| H["Hot key: L1, nhân bản"]
  S --> I["INFO: memory, fork, CPU"]
  I --> N["Mạng, swap, THP"]
```

**3 ý phải nói:**

1. **Thay `KEYS` bằng `SCAN`**, chặn lệnh nguy hiểm bằng ACL hoặc `rename-command`; tìm thủ phạm bằng `SLOWLOG GET`.
2. **Big key**: chia theo bucket, xoá bằng **`UNLINK`**, đọc từng phần bằng `HSCAN`.
3. **Hot key** nằm trên một slot, một node, một core: **L1 local cache** vài giây, **nhân bản key**, đọc replica.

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

## Câu hỏi nối tiếp

- **Redis dùng cho rate limiter làm tăng p99 API?** Timeout ngắn + fail-open, hoặc đếm cục bộ rồi đồng bộ định kỳ.
- **Phòng big key từ đầu thế nào?** Quy ước kích thước (ví dụ ≤ 10 KB, ≤ 5.000 phần tử) và kiểm trong review.
- **Bẫy:** "Redis Cluster tự giải quyết hot key." Cluster chia key, không chia một key.
