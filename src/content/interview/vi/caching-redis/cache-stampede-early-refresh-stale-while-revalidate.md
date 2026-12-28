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

Quá hạn mềm thì vẫn trả bản cũ, còn một request nạp lại ở nền (stale-while-revalidate). Đổi lại, có lúc đọc dữ liệu hơi cũ.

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

## 1. Lock bảo vệ DB nhưng request vẫn phải chờ

Trang chủ nhận 2.000 request mỗi giây, key của nó nạp mất 2 giây. Key hết hạn, một request giành được lock và đi nạp. DB chỉ chạy một query, nhưng khoảng 4.000 request tới trong 2 giây đó đều đứng chờ, nên p99 vọt lên.

Muốn không ai chờ thì lúc cần nạp lại, bản cũ phải còn trong cache để trả.

## 2. Lưu hạn mềm `expiresAt` trong giá trị

Giá trị trong Redis mang thêm trường `expiresAt`, ví dụ 1 phút, còn TTL của key đặt 10 phút. Request nào đọc thấy đã quá `expiresAt` thì thử lấy lock. Lấy được thì giao việc nạp cho thread nền, rồi cả nó lẫn những request khác đều trả bản cũ ngay.

Có một biến thể không cần lock là XFetch: càng gần hạn, mỗi lần đọc càng dễ tự nạp lại theo xác suất. Hạn mềm dễ đọc và dễ debug hơn, nên chọn nó trước.

## 3. Caffeine có sẵn `refreshAfterWrite`

Cache nằm trong JVM thì không phải tự viết:

```java
LoadingCache<String, Page> cache = Caffeine.newBuilder()
    .refreshAfterWrite(Duration.ofMinutes(1))   // quá 1 phút: lần đọc sau trả bản cũ, nạp lại async
    .expireAfterWrite(Duration.ofMinutes(10))   // quá 10 phút mới bỏ hẳn
    .build(key -> pageService.load(key));
```

Lần đọc đầu tiên khi cache còn trống vẫn phải chờ. Nếu biết trước vài key nóng nhất, cho một job nạp định kỳ là đơn giản hơn cả.

## Câu hỏi nối tiếp

- **Avalanche, breakdown khác nhau thế nào?** Xem [cache avalanche và breakdown](https://steelreed.com/interview/caching-redis/cache-avalanche-breakdown/).
- **Nạp nền lỗi thì sao?** Giữ bản cũ thêm một lúc và log lỗi; đừng xoá key.
- **Bẫy:** Đem cách này dùng cho số dư, tồn kho hay giá lúc thanh toán thì khách trả tiền theo số cũ. Những chỗ đó phải đọc mới.
