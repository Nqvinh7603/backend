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

**Redis** là kho key-value **trong RAM** có sẵn **nhiều kiểu dữ liệu**. Chọn đúng kiểu thì mỗi việc là **một lệnh chạy trên server**, nhanh và không bị xen ngang.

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

## 1. Kiểu nào cho việc gì?

Giống hộp đồ nghề: đinh vít thì tua vít, đinh thì búa. Chọn sai kiểu thì phải kéo cả dữ liệu về app để xử lý.

| Kiểu | Ví dụ dùng | Lệnh tiêu biểu |
|---|---|---|
| String | Cache JSON, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Object nhiều field, giỏ hàng | `HSET`, `HINCRBY` |
| List | Feed gần đây, hàng đợi đơn giản | `LPUSH`, `LTRIM` |
| Set | Tag, người đã like | `SADD`, `SISMEMBER` |
| Sorted set | Leaderboard, hàng đợi trễ | `ZADD`, `ZREVRANK` |
| Stream | Log sự kiện có consumer group | `XADD`, `XREADGROUP` |

## 2. Hash hay JSON string cho một user?

- **Hash**: cần sửa **từng field** (`HINCRBY` điểm thưởng) mà không ghi đè cả object.
- **JSON string**: luôn đọc ghi **nguyên khối**, object lồng nhau.

Hash nhỏ (mặc định ≤ 512 field) được lưu dạng nén `listpack`, rất tiết kiệm RAM.

## 3. Sorted set nhanh nhờ đâu?

Bên trong là **skiplist + hashtable**: `ZADD` và `ZREVRANK` đều O(log N), lấy top 10 cũng O(log N). Leaderboard hàng chục triệu người chơi vẫn chạy tốt trên một sorted set.

## Câu hỏi nối tiếp

- **Khi nào không dùng Redis?** Cần truy vấn tuỳ ý, join, transaction bền, hoặc dữ liệu lớn hơn RAM nhiều.
- **Xem một key tốn bao nhiêu RAM?** `MEMORY USAGE key`, `OBJECT ENCODING key`.
- **Bẫy:** "Redis chỉ là cache string." Giá trị lớn nhất là cấu trúc dữ liệu chạy atomic trên server.
