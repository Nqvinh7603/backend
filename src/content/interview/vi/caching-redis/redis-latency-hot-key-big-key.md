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

Redis chạy lệnh trên một luồng, nên một lệnh chậm hay một key quá to làm mọi client chờ theo. Key quá nóng dồn tải vào một node, thêm node không giúp gì.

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

## 1. Lệnh `KEYS` chặn Redis: thay bằng `SCAN`

`KEYS user:*` duyệt toàn bộ key. Với vài chục triệu key, Redis bận hàng giây và mọi `GET` tới sau phải đợi.

`SLOWLOG GET` cho biết lệnh nào đã chạy lâu, `LATENCY DOCTOR` gợi ý nguyên nhân. Thay bằng `SCAN 0 MATCH user:* COUNT 1000`, mỗi lượt duyệt một ít rồi nhường client khác. Dùng ACL cấm `KEYS`, `FLUSHALL`.

## 2. Big key: đọc bằng `HSCAN`, xoá bằng `UNLINK`

`redis-cli --bigkeys` tìm ra hash 5 triệu field hay string trên 10 MB. Đọc cả key một lần thì nghẽn cả luồng lẫn băng thông, nên đọc từng phần bằng `HSCAN`. Xoá bằng `DEL` cũng chặn luồng; `UNLINK` gỡ key ngay, thu hồi bộ nhớ ở nền.

Về lâu dài phải chia nhỏ, ví dụ theo ngày: `user:{id}:events:{yyyymmdd}`.

## 3. Hot key: cache local và nhân bản key

Cluster tính slot từ tên key, nên 200 nghìn lượt đọc mỗi giây của một key đều về một node. Resharding chỉ chuyển tải đó sang node khác.

Thử cache local trong app vài giây trước. 20 instance, mỗi cái hỏi Redis mỗi giây một lần, thì node đó còn 20 lượt đọc. Đổi lại, dữ liệu cũ vài giây. Chưa đủ thì nhân key thành `key#0..key#N` rồi đọc ngẫu nhiên một bản, hoặc đọc từ replica.

## Câu hỏi nối tiếp

- **Phòng big key từ đầu?** Quy ước kích thước (≤ 10 KB, ≤ 5.000 phần tử), kiểm trong review.
- **Nguyên nhân hạ tầng?** Swap, Transparent Huge Pages, đĩa chậm khi ghi AOF.
- **Bẫy:** Thêm node vào Cluster để cứu một hot key. Một key không cắt đôi được, nên tốn thêm máy mà p99 vẫn vậy.
