---
title: "Khi nào dùng local cache trong JVM thay vì (hoặc cùng với) Redis?"
level: mid
access: pro
order: 180
subtopic: cache-basics
tier: extended
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
quiz:
  question: "6 pod dùng Caffeine (L1) trước Redis (L2). Admin đổi config và pod A xoá L1 của nó. Năm pod còn lại thì sao?"
  options:
    - "Cũng được xoá, vì Caffeine tự đồng bộ giữa các pod"
    - "Vẫn giữ bản cũ tới khi hết TTL L1 hoặc nhận sự kiện invalidation"
    - "Tự đọc lại từ Redis ngay, vì Redis là tầng L2 dùng chung"
    - "Báo lỗi vì L1 và L2 không còn khớp nhau"
  answer: 1
  why: "Mỗi pod giữ bản L1 riêng trong heap, không ai đồng bộ hộ. Phải phát sự kiện (Pub/Sub, Kafka) và giữ TTL L1 ngắn, vì Pub/Sub có thể mất message."
  wrong:
    - "Caffeine là cache trong heap của từng JVM, không có cơ chế đồng bộ qua mạng giữa các pod."
    - "L1 của năm pod kia vẫn còn entry, nên chúng trả luôn từ L1 và không hỏi tới Redis."
    - "Không có gì so L1 với L2, nên pod cứ lặng lẽ trả bản cũ chứ không báo lỗi."
---

## Trả lời ngắn

Local cache (Caffeine) nhanh nhất nhưng mỗi pod một bản; Redis dùng chung. Thường đọc L1 local, rồi L2 Redis, rồi DB.

```mermaid
flowchart TD
  R["Request"] --> L1{"L1 Caffeine<br/>~100 ns"}
  L1 -->|"miss"| L2{"L2 Redis<br/>0,2–1 ms"}
  L2 -->|"miss"| DB["DB"]
  W["Dữ liệu đổi"] -->|"Pub/Sub, Kafka"| L1
```

**3 ý phải nói:**

1. L1 chỉ cho dữ liệu nhỏ, đọc nhiều, cũ vài giây được.
2. Xoá L1 ở mọi pod bằng sự kiện, kèm TTL ngắn.
3. L1 tốn heap, ảnh hưởng GC.

## 1. Chọn dữ liệu cho Caffeine và cho Redis

Bảng phí ship có vài chục dòng, cả tuần mới sửa một lần, mà trang sản phẩm nào cũng đọc. Hỏi Redis thì mỗi lần tốn 0,2–1 ms đi mạng. Để ngay trong heap thì chỉ khoảng 100 ns, nên dữ liệu kiểu này hợp với Caffeine.

Giỏ hàng hay phiên đăng nhập thì để ở Redis: pod nào cũng phải thấy cùng một bản, và Redis chứa được hàng chục GB trong khi L1 bị giới hạn bởi heap. Chưa đo thấy Redis chậm thì chỉ dùng Redis cho đơn giản.

## 2. Đặt L1 trước Redis

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // gộp các lần nạp cùng key
```

`maximumSize` giữ cho heap không phình. Nhiều thread trong pod cùng hỏi một key đang thiếu thì chỉ một thread đi nạp.

## 3. Xoá L1 trên mọi pod khi dữ liệu đổi

Pod A sửa phí ship và xoá L1 của nó, các pod khác vẫn trả giá cũ. Cách đơn giản nhất là TTL ngắn, 5–30 giây. Cần nhanh hơn thì làm theo thứ tự:

1. Sửa DB.
2. Xoá key trong Redis.
3. Phát sự kiện qua Pub/Sub hoặc Kafka để mọi pod xoá L1.

Phát sự kiện trước khi xoá Redis thì pod sẽ nạp lại bản cũ. Pub/Sub có thể mất message, nên vẫn giữ TTL.

## Câu hỏi nối tiếp

- **Key quá nóng trên Redis Cluster?** L1 local là cách đỡ hiệu quả nhất.
- **Cái gì không nên vào L1?** Thứ mà dữ liệu cũ gây sai nghiệp vụ: tồn kho, số dư.
- **Bẫy:** Thêm L1 cho mọi thứ thì cùng một user tải lại trang có thể thấy hai giá khác nhau, tuỳ request rơi vào pod nào.
