---
title: "Dùng lock chống cache stampede thì mỗi lần key nóng hết hạn p99 vọt lên. Làm sao không ai phải chờ nạp lại?"
level: senior
access: pro
order: 350
subtopic: cache-failures
tier: extended
tags: [cache-stampede, thundering-herd, refresh-ahead, stale-while-revalidate, caffeine]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, multi-level-cache-local-redis, redis-ttl-expiration-eviction]
quiz:
  question: "Key trang chủ nạp mất 2 giây. Dùng lock `SET NX` thì mỗi lần hết hạn, request phải chờ 2 giây. Cách nào giữ p99 thấp?"
  options:
    - "Tăng TTL lên 24 giờ để hiếm khi hết hạn"
    - "Bỏ lock để mọi request tự nạp song song"
    - "Hạn mềm trong giá trị: quá hạn mềm thì trả bản cũ, một request nạp lại ở nền"
    - "Thêm replica Redis để chia tải đọc"
  answer: 2
  why: "Stale-while-revalidate: không ai chờ vì bản cũ vẫn được trả, chỉ một request (giữ lock) nạp lại ở nền. TTL dài làm dữ liệu cũ lâu, bỏ lock gây đúng stampede, replica không giúp gì khi key hết hạn."
  wrong:
    - "TTL 24 giờ làm dữ liệu trang chủ cũ lâu hơn, và mỗi lần hết hạn request vẫn phải chờ 2 giây."
    - "Bỏ lock thì mọi request cùng nạp, đúng là stampede. Mỗi request vẫn mất 2 giây, còn DB gánh thêm tải."
    - "Replica chỉ chia tải đọc. Key hết hạn thì replica nào cũng miss, request vẫn phải chờ nạp lại."
---

## Trả lời ngắn

**Làm mới trước khi hết hạn**: trả bản cũ trong lúc một request nạp lại ở nền (**stale-while-revalidate**). Đổi lại: có lúc đọc dữ liệu hơi cũ.

```mermaid
flowchart TD
  R["Request đọc key"] --> F{"Quá hạn mềm?"}
  F -->|"chưa"| V["Trả giá trị"]
  F -->|"rồi"| L{"Giành được lock?"}
  L -->|"được"| B["Trả bản cũ + nạp lại ở nền"]
  L -->|"không"| V
```

**3 ý phải nói:**

1. Hạn mềm ngắn, TTL thật dài.
2. Một request nạp, còn lại đọc bản cũ.
3. Chỉ cho dữ liệu chịu được cũ.

## 1. Ba cách làm mới trước

Giống quán cà phê pha mẻ mới khi bình còn một phần tư, không đợi bình cạn rồi bắt khách chờ.

| Cách | Làm gì |
|---|---|
| Hạn mềm (logical expiry) | lưu `expiresAt` trong giá trị, TTL Redis dài hơn; quá hạn mềm thì nạp nền |
| Hết hạn sớm theo xác suất (XFetch) | càng gần hạn, mỗi lần đọc càng dễ tự nạp lại; không cần lock |
| Refresh-ahead trong JVM | Caffeine `refreshAfterWrite` |

## 2. Caffeine trông thế nào?

```java
LoadingCache<String, Page> cache = Caffeine.newBuilder()
    .refreshAfterWrite(Duration.ofMinutes(1))   // quá 1 phút: lần đọc sau trả bản cũ, nạp lại async
    .expireAfterWrite(Duration.ofMinutes(10))   // quá 10 phút mới bỏ hẳn
    .build(key -> pageService.load(key));
```

## 3. Khi nào không dùng?

- Số dư, tồn kho, giá lúc thanh toán: phải đọc mới, không trả bản cũ.
- Key ít người đọc: làm mới nền tốn công mà không ai hưởng.
- Top key biết trước: cho job nền làm mới định kỳ, đơn giản hơn.

## Câu hỏi nối tiếp

- **Avalanche, breakdown khác nhau thế nào?** Xem [cache avalanche và breakdown](https://steelreed.com/interview/caching-redis/cache-avalanche-breakdown/).
- **Nạp nền lỗi thì sao?** Giữ bản cũ thêm một lúc và log lỗi; đừng xoá key.
- **Bẫy:** "Lock là đủ." Lock chặn DB quá tải, nhưng mọi request vẫn chờ người nạp.
