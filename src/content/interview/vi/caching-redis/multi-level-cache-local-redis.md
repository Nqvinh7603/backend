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

**Local cache** (Caffeine) nhanh nhất nhưng **mỗi pod một bản riêng**; **Redis** là cache **dùng chung**. Thường xếp: **L1 local, L2 Redis, rồi DB**.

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

## 1. Hai loại cache khác nhau ra sao?

Giống ngăn bàn riêng của từng người (L1) và tủ hồ sơ chung của phòng (L2).

| | Local (Caffeine) | Redis |
|---|---|---|
| Tốc độ | ~100 ns | 0,2–1 ms (qua mạng) |
| Dung lượng | giới hạn bởi heap | hàng chục GB |
| Giữa các pod | mỗi pod một bản | một bản chung |

## 2. Viết L1 thế nào?

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // gộp các lần nạp cùng key
```

## 3. Xoá L1 ở nhiều pod thế nào?

- TTL ngắn (5–30 giây): đơn giản nhất.
- Phát sự kiện qua Redis Pub/Sub hoặc Kafka để mọi pod xoá key. Pub/Sub có thể mất message, nên vẫn giữ TTL.

## Câu hỏi nối tiếp

- **Key quá nóng trên Redis Cluster?** L1 local là cách đỡ hiệu quả nhất.
- **Cái gì không nên vào L1?** Thứ mà dữ liệu cũ gây sai nghiệp vụ: tồn kho, số dư.
- **Bẫy:** "Thêm local cache luôn tốt hơn." Nó tạo nhiều bản có thể lệch nhau, khó debug.
