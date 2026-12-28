---
title: "Redis có những kiểu dữ liệu chính nào và mỗi kiểu dùng cho bài toán gì?"
level: junior
access: pro
order: 210
subtopic: redis-core
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
quiz:
  question: "Cần leaderboard 10 triệu người chơi, điểm cập nhật liên tục và phải lấy được thứ hạng của một người. Kiểu dữ liệu nào hợp nhất?"
  options:
    - "List, sort lại sau mỗi lần cập nhật điểm"
    - "Sorted set, với `ZADD` và `ZREVRANK`"
    - "Hash, mỗi field là điểm của một người"
    - "Set, vì mỗi người chơi chỉ xuất hiện một lần"
  answer: 1
  why: "Sorted set là skiplist + hashtable nên cập nhật điểm và lấy hạng đều O(log N) trên server. Hash và Set không có thứ tự, còn List phải sort lại cả danh sách."
  wrong:
    - "Sort lại 10 triệu phần tử sau mỗi lần đổi điểm là quá đắt, và List không có lệnh lấy hạng theo người chơi."
    - "Hash lấy điểm một người rất nhanh nhưng không có thứ tự. Muốn biết hạng phải kéo hết về rồi sort."
    - "Đúng là Set giữ phần tử duy nhất, nhưng nó không lưu điểm và không có thứ tự để xếp hạng."
---

## Trả lời ngắn

Redis là kho key-value trong RAM có sẵn nhiều kiểu dữ liệu. Chọn đúng kiểu thì mỗi việc là một lệnh chạy ngay trên server, nhanh và không bị lệnh khác xen ngang.

```mermaid
flowchart TD
  Q{"Bài toán là gì?"} -->|"cache, counter, lock"| S["String"]
  Q -->|"sửa từng field"| H["Hash"]
  Q -->|"phần tử duy nhất"| ST["Set"]
  Q -->|"xếp hạng, hàng đợi trễ"| Z["Sorted set"]
  Q -->|"log có consumer group"| X["Stream"]
```

**3 ý phải nói:**

1. Một lệnh trên server, không đọc về app.
2. Hash khi sửa từng field.
3. Sorted set cho xếp hạng, O(log N).

## 1. Tránh mất cập nhật bằng `HINCRBY`

User đang có 50 điểm, lưu trong một chuỗi JSON. Hai request cùng cộng 10: cả hai đọc ra 50, cùng ghi đè 60. Đáng lẽ phải là 70.

Lưu user bằng hash thì mỗi request chỉ gọi `HINCRBY user:42 points 10`. Redis chạy lần lượt từng lệnh nên ra 70. JSON string hợp khi lúc nào cũng đọc ghi nguyên khối.

Hash nhỏ (mặc định tới 512 field, giá trị ngắn) được nén dạng `listpack`, đỡ tốn RAM.

## 2. Chọn kiểu dữ liệu theo bài toán

| Kiểu | Ví dụ dùng | Lệnh tiêu biểu |
|---|---|---|
| String | Cache JSON, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Object nhiều field, giỏ hàng | `HSET`, `HINCRBY` |
| List | Feed gần đây, hàng đợi đơn giản | `LPUSH`, `LTRIM` |
| Set | Tag, người đã like | `SADD`, `SISMEMBER` |
| Sorted set | Leaderboard, hàng đợi trễ | `ZADD`, `ZREVRANK` |
| Stream | Log sự kiện có consumer group | `XADD`, `XREADGROUP` |

## 3. Lấy thứ hạng bằng Sorted set

Để điểm của 10 triệu người chơi trong hash thì muốn biết hạng phải kéo hết về rồi sort. Sorted set giữ sẵn thứ tự bằng skiplist, kèm một hashtable để tra điểm theo tên. `ZADD` đổi điểm và `ZREVRANK` lấy hạng đều O(log N): 10 triệu phần tử thì cỡ 24 bước.

## Câu hỏi nối tiếp

- **Khi nào không dùng Redis?** Cần truy vấn tuỳ ý, join, transaction bền, hoặc dữ liệu lớn hơn RAM nhiều.
- **Xem một key tốn bao nhiêu RAM?** `MEMORY USAGE key`, `OBJECT ENCODING key`.
- **Bẫy:** Chỉ kể Redis là chỗ cất JSON. Đọc về, sửa rồi ghi lại thì hai request cùng lúc là mất cập nhật.
