---
title: "Stream Gatherers (Java 24) là gì, và khi nào dùng thay cho collect hay vòng for?"
level: mid
access: pro
order: 770
subtopic: lambda-streams
tier: extended
tags: [stream, gatherers, java-24, java-25, virtual-thread]
posts: [nang-java-21-len-25, lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-stream-collectors-tomap-reduce, java-25-lts-whats-new]
quiz:
  question: "`Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList()` trả về gì?"
  options:
    - "`[[1, 2], [2, 3], [3, 4], [4, 5]]`"
    - "`[[1, 2], [3, 4]]`, phần tử 5 bị bỏ"
    - "`[[1, 2], [3, 4], [5]]`"
    - "Ném lỗi vì 5 phần tử không chia hết cho 2"
  answer: 2
  why: "`windowFixed(2)` cắt thành từng nhóm 2 phần tử, nhóm cuối giữ phần còn lại. Cửa sổ chồng lên nhau `[[1, 2], [2, 3], …]` là `windowSliding(2)`."
  wrong:
    - "Cửa sổ chồng lên nhau như vậy là kết quả của `windowSliding(2)`; `windowFixed` cắt thành nhóm rời nhau."
    - "Phần tử dư không bị bỏ: cửa sổ cuối vẫn được trả ra, chỉ là ngắn hơn."
    - "Số phần tử không cần chia hết; cửa sổ cuối chỉ chứa phần còn lại."
---

## Trả lời ngắn

**Gatherer** là **toán tử trung gian tự định nghĩa** cho Stream, gọi bằng `.gather(...)`: gom lô, cửa sổ, gọi song song. Chính thức từ **Java 24** (JEP 485).

| Gatherer có sẵn | Làm gì |
| --- | --- |
| `windowFixed(n)` | cắt thành lô n phần tử |
| `windowSliding(n)` | cửa sổ trượt n phần tử |
| `scan(init, f)` | cộng dồn, trả mọi bước |
| `fold(init, f)` | gộp thành một kết quả |
| `mapConcurrent(n, f)` | gọi `f` song song tối đa n, giữ thứ tự |

**3 ý phải nói:**

1. Trung gian, còn `collect` là bước cuối.
2. Có trạng thái giữa các phần tử.
3. `mapConcurrent` chạy trên virtual thread.

## 1. Dùng thế nào?

Giống máy đóng thùng trên băng chuyền: đủ 500 món thì đóng một thùng.

```java
events.stream().gather(Gatherers.windowFixed(500)).forEach(repo::saveAll);

Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();  // [1, 3, 6]

ids.stream().gather(Gatherers.mapConcurrent(10, client::price)).toList();   // tối đa 10 lời gọi cùng lúc
```

## 2. Khi nào không dùng?

- Gộp về một `Map` hay `List`: `collect` vẫn là đúng chỗ.
- Logic dài, nhiều nhánh: vòng `for` dễ đọc hơn một gatherer tự viết.
- Gọi I/O song song cần huỷ khi lỗi và timeout: dùng `StructuredTaskScope`.

## Câu hỏi nối tiếp

- **Tự viết gatherer thế nào?** `Gatherer.ofSequential(initializer, integrator, finisher)`; integrator trả `false` để dừng sớm.
- **`mapConcurrent` có giữ thứ tự không?** Có, kết quả theo thứ tự đầu vào dù xong theo thứ tự khác.
- **Bẫy:** "`mapConcurrent` giống `parallel()`." `parallel()` chia việc CPU cho ForkJoinPool; `mapConcurrent` dành cho việc chờ I/O.
