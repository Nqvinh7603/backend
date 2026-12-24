---
title: "Hot key, big key và lệnh chậm làm tăng p99 của Redis: bạn phát hiện và xử lý thế nào?"
level: senior
access: max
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
  wrong:
    - "Thêm node chỉ chia lại slot. Mọi lần đọc key nóng vẫn về đúng node đang giữ slot của nó."
    - "Slot tính từ tên key, nên một key chỉ có một slot. Cluster không tách một key ra nhiều chỗ."
    - "Resharding chỉ dời key nóng, kèm 200K lần đọc mỗi giây, sang node khác. Node đó sẽ quá tải thay."
---

## Trả lời ngắn

Redis chạy lệnh **trên một luồng**, nên lệnh chậm hay **key quá to** làm **mọi client** chậm theo. **Key quá nóng** dồn tải vào **một node**, nên thêm node không giúp.

```mermaid
flowchart TD
  T["p99 tăng, client timeout"] --> S["SLOWLOG, LATENCY DOCTOR"]
  S -->|"lệnh chậm, big key"| K["SCAN, UNLINK, chia nhỏ"]
  T -->|"một node quá tải"| H["Hot key: cache local, nhân bản"]
```

**3 ý phải nói:**

1. Thay `KEYS` bằng `SCAN`.
2. Big key thì chia nhỏ, xoá bằng `UNLINK`.
3. Hot key thì cache local vài giây.

## 1. Lệnh chậm là gì, tìm ở đâu?

Giống một quầy có một nhân viên: một khách làm thủ tục lâu là cả hàng phải chờ.

- `KEYS *` duyệt cả kho key, vài chục triệu key là chặn hàng giây. Dùng `SCAN 0 MATCH user:* COUNT 1000`.
- Chặn lệnh nguy hiểm (`KEYS`, `FLUSHALL`) bằng ACL.
- Tìm thủ phạm: `SLOWLOG GET`, `LATENCY DOCTOR`.

## 2. Big key xử lý thế nào?

Ví dụ: hash 5 triệu field, string trên 10 MB.

| Gây ra | Xử lý |
|---|---|
| đọc cả key chậm, tốn băng thông | chia theo ngày: `user:{id}:events:{yyyymmdd}` |
| xoá chặn luồng | `UNLINK` (xoá ở nền) |
| đọc toàn bộ một lần | đọc từng phần bằng `HSCAN` |

Tìm bằng `redis-cli --bigkeys`.

## 3. Hot key xử lý thế nào?

Một key nhận 200 nghìn lượt đọc/giây nằm trên **một node**.

- Cache local vài giây ở app: hiệu quả nhất.
- Nhân bản thành `key#0..key#N`, đọc ngẫu nhiên.
- Đọc từ replica.

## Câu hỏi nối tiếp

- **Phòng big key từ đầu?** Quy ước kích thước (≤ 10 KB, ≤ 5.000 phần tử), kiểm trong review.
- **Nguyên nhân hạ tầng?** Swap, Transparent Huge Pages, đĩa chậm khi ghi AOF.
- **Bẫy:** "Redis Cluster tự giải quyết hot key." Cluster chia nhiều key ra nhiều node, không chia một key.
