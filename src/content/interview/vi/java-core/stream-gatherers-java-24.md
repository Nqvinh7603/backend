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

Gatherer là bước trung gian tự định nghĩa cho Stream, gọi bằng `.gather(...)`. Chính thức từ Java 24 (JEP 485).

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

## 1. Ghi 1.200 event xuống DB theo lô 500

`map` chỉ thấy từng phần tử nên không gom lô được. Trước Java 24, bạn phải tự giữ một list trong vòng `for`, đủ 500 thì ghi, và nhớ ghi nốt phần dư. `windowFixed(500)` làm đúng việc đó: 1.200 event ra ba lô 500, 500 và 200. Lô cuối ngắn hơn nhưng không bị bỏ.

```java
events.stream().gather(Gatherers.windowFixed(500)).forEach(repo::saveAll);

Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();  // [1, 3, 6]
```

Nếu cần các cửa sổ chồng lên nhau, như trung bình ba ngày gần nhất, thì dùng `windowSliding(3)`.

## 2. `mapConcurrent(10, ...)` giới hạn 10 lời gọi cùng lúc

```java
ids.stream().gather(Gatherers.mapConcurrent(10, client::price)).toList();
```

Mỗi lời gọi chạy trên một virtual thread. Đủ 10 lời gọi đang chạy thì phần tử tiếp theo phải chờ, nên service giá không bị dồn tải.

## 3. Trường hợp nên giữ `collect`, `for` hoặc `StructuredTaskScope`

Gom về `Map` hay `List` thì `collect` đã đủ. Logic dài nhiều nhánh thì vòng `for` dễ đọc hơn một gatherer tự viết. Gọi I/O cần timeout chung, hoặc một việc lỗi phải huỷ ngay các việc còn lại, thì hợp với `StructuredTaskScope` (ở Java 25 vẫn là preview).

## Câu hỏi nối tiếp

- **Tự viết gatherer thế nào?** `Gatherer.ofSequential(initializer, integrator, finisher)`; integrator trả `false` để dừng sớm.
- **`mapConcurrent` có giữ thứ tự không?** Có, kết quả theo thứ tự đầu vào dù lời gọi sau xong trước.
- **Bẫy:** Dùng `parallel()` để gọi HTTP vì tưởng nó giống `mapConcurrent`. `parallel()` chạy trên ForkJoinPool dùng chung, nên các thread ít ỏi đó bị giữ lại để chờ mạng.
