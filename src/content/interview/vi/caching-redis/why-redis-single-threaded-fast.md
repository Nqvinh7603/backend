---
title: "Vì sao Redis đơn luồng mà vẫn nhanh, và Redis 6+ còn đơn luồng không?"
level: junior
access: pro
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
  wrong:
    - "Tuần tự chỉ đúng cho từng lệnh. Ở đây là hai lệnh, cộng một bước tính nằm ngoài Redis."
    - "I/O threads chỉ đọc và ghi socket. Lệnh vẫn chạy trên một luồng và Redis không khoá key nào."
    - "Có race thật, nhưng không phải vì chạy song song. Lệnh vẫn chạy lần lượt trên một luồng, chỉ là lệnh khác chen vào giữa."
---

## Trả lời ngắn

Redis nhanh vì **dữ liệu trong RAM** và **một luồng** chạy lệnh, **không cần lock**. Mỗi lệnh **atomic**, nhưng `GET` rồi tính ở app rồi `SET` là **hai lệnh**, client khác vẫn chen vào được.

```mermaid
flowchart TD
  C["Hàng nghìn kết nối"] --> IO["I/O threads, Redis 6+"]
  IO --> E["Một luồng chạy lệnh"]
  E --> RAM["Dữ liệu trong RAM"]
  E -->|"việc nặng"| BG["Nền: lazy free, BGSAVE"]
```

**3 ý phải nói:**

1. Nút thắt là mạng, không phải CPU.
2. Chuỗi nhiều lệnh không atomic.
3. Một lệnh chậm chặn tất cả.

## 1. Thời gian một request nằm ở đâu?

Giống quán phở một đầu bếp: nấu mỗi tô vài giây, khách chờ chủ yếu vì đường đi. Thêm đầu bếp chỉ thêm chuyện tranh bếp.

| Phần | Thời gian |
|---|---|
| Chạy lệnh `GET` | cỡ micro giây |
| Round-trip mạng | 0,1–1 ms |

Một instance dễ đạt **100K+ lệnh/giây**. Từ Redis 6, đọc ghi socket có thể đa luồng, nhưng **lệnh vẫn chạy trên một luồng**.

## 2. App đã hết race condition chưa?

**Chưa.** Hai client cùng trừ kho:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // mất một lần trừ
```

Sửa bằng lệnh atomic (`DECR`), Lua script, hoặc `WATCH`/`MULTI`.

## 3. Mặt trái của một luồng là gì?

**Một lệnh chậm chặn mọi client**: `KEYS *`, `DEL` key rất lớn, Lua chạy lâu.

- Dùng `SCAN` thay `KEYS`, `UNLINK` thay `DEL` (xoá ở luồng nền).
- Lưu đĩa (BGSAVE) chạy ở process con.

## Câu hỏi nối tiếp

- **Tận dụng nhiều core thế nào?** Chạy nhiều instance hoặc Redis Cluster.
- **Một core CPU 100% nghĩa là gì?** Cần shard, không phải mua máy nhiều core hơn.
- **Bẫy:** "Redis một luồng nên app không có race condition." Race xảy ra **giữa** các lệnh, không phải trong một lệnh.
