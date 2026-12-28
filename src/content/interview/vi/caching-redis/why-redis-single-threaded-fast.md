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

Dữ liệu nằm trong RAM, một luồng chạy lệnh nên không cần lock. Redis 6+ thêm luồng đọc ghi socket, lệnh vẫn chạy trên một luồng. Từng lệnh atomic, `GET` rồi `SET` thì không.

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

## 1. Nút thắt là mạng, không phải CPU

`GET` chạy trong Redis mất cỡ micro giây. Gói tin đi từ app tới Redis rồi quay về mất 0,1–1 ms, lâu hơn nhiều lần. Thêm luồng chạy lệnh chỉ rút ngắn phần vốn đã rất nhỏ, mà lại phải khoá dữ liệu.

Một instance vì thế dễ đạt hơn 100 nghìn lệnh mỗi giây. Nhiều kết nối quá thì đọc ghi socket mới là chỗ nặng, nên Redis 6 cho bật I/O threads để chia riêng phần đó.

## 2. Race condition giữa `GET` và `SET`

Hai client cùng đọc tồn kho, trừ 1 trong Java rồi ghi lại. Redis chạy đúng thứ tự từng lệnh mà kho vẫn sai:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // mất một lần trừ
```

Bán hai món nhưng kho chỉ giảm một. Trừ đơn giản thì dùng `DECR`, đọc và ghi gói trong một lệnh. Cần kiểm tra trước khi trừ thì viết Lua script hoặc dùng `WATCH`/`MULTI`.

## 3. Lệnh chậm như `KEYS *` chặn mọi client

`KEYS *` duyệt hết mọi key, trong lúc đó không client nào được phục vụ. `DEL` key rất lớn hay Lua script chạy lâu cũng vậy.

Duyệt key thì dùng `SCAN`, nó trả từng phần nên lệnh khác xen vào được. Xoá key lớn thì dùng `UNLINK`, bộ nhớ được giải phóng ở luồng nền. `BGSAVE` lưu đĩa đã chạy sẵn ở process con.

## Câu hỏi nối tiếp

- **Tận dụng nhiều core thế nào?** Chạy nhiều instance hoặc Redis Cluster.
- **Một core CPU 100% nghĩa là gì?** Luồng chạy lệnh đã kịch trần, cần shard.
- **Bẫy:** Tin rằng Redis một luồng thì app hết race condition là sẽ bán lố hàng. Race nằm ở khoảng giữa hai lệnh.
