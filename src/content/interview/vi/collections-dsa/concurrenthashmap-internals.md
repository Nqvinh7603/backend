---
title: "ConcurrentHashMap (Java 8+) đảm bảo thread-safe bên trong như thế nào?"
level: mid
access: pro
order: 430
subtopic: concurrent-collections
tags: [concurrency, concurrenthashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [hashmap-internals, thread-safe-collections-java, map-compute-merge-methods]
quiz:
  question: "Hai thread cùng `put` vào `ConcurrentHashMap` (Java 8+) với hai key rơi vào hai bucket khác nhau. Chuyện gì xảy ra?"
  options:
    - "Một thread phải chờ vì mỗi lần `put` đều khoá toàn bộ map"
    - "Một thread phải chờ vì map chia sẵn 16 segment cố định"
    - "Cả hai phải chờ counter `size()` cập nhật xong mới được trả về"
    - "Chạy song song: chỉ khoá node đầu bucket, hoặc CAS bucket rỗng"
  answer: 3
  why: "Từ Java 8, ghi chỉ khoá node đầu của bucket (hoặc CAS vào bucket rỗng), nên khác bucket thì không chặn nhau. Segment cố định là thiết kế của Java 7, đã bị bỏ."
  wrong:
    - "Khoá cả map là kiểu `Hashtable` hay `synchronizedMap`. `ConcurrentHashMap` chỉ khoá đúng bucket đang ghi."
    - "Segment là thiết kế của Java 7, đã bỏ từ Java 8. Giờ khoá theo từng bucket."
    - "Bộ đếm được cộng bằng CAS, không có khoá chung nào bắt `put` phải chờ."
---

## Trả lời ngắn

**Đọc không khoá**, **ghi chỉ khoá đúng một bucket**: bucket rỗng thì chèn bằng **CAS**, có sẵn node thì **khoá node đầu**.

```mermaid
flowchart TD
  P["put(k, v)"] --> H["hash → bucket"]
  H --> E{"Bucket rỗng?"}
  E -->|"Có"| C["CAS chèn node"]
  E -->|"Không"| S["synchronized<br/>node đầu bucket"]
  G["get(k)"] -->|"volatile read"| R["Đọc, không khoá"]
```

**3 ý phải nói:**

1. Khác bucket thì ghi song song.
2. `compute`, `merge` nguyên tử, hàm truyền vào phải ngắn.
3. Không cho `null` để `get` không mơ hồ.

## 1. Java 7 và Java 8 khác gì?

Giống siêu thị: Java 7 chia 16 quầy cố định; Java 8 mỗi kệ hàng có khoá riêng, nhiều người lấy hàng cùng lúc hơn.

| Tiêu chí | Java 7 | Java 8+ |
|---|---|---|
| Đơn vị khoá | 16 `Segment` cố định | từng bucket |
| Mức song song | bằng số segment | gần bằng số bucket |

## 2. `put` chạy ra sao?

- Bucket rỗng: chèn bằng **CAS** (compare-and-swap: ghi nếu chưa ai đổi), không khoá.
- Đang resize: thread giúp chuyển dữ liệu trước.
- Còn lại: `synchronized` trên node đầu rồi chèn.

```java
map.merge("a", 1, Integer::sum);         // cộng dồn nguyên tử
map.computeIfAbsent(k, key -> load());   // load() phải ngắn, không gọi mạng
```

## 3. Vì sao không cho `null`?

Để `get` trả `null` chỉ có một nghĩa: không có key. Map đồng thời không thể vừa `containsKey` vừa `get` atomic để phân biệt.

## Câu hỏi nối tiếp

- **`size()` có chính xác không?** Đếm phân tán kiểu `LongAdder`, chỉ là ước lượng khi đang có thread ghi.
- **Vì sao `computeIfAbsent` gọi API chậm là nguy hiểm?** Nó giữ khoá bucket, các thread khác cùng bucket phải chờ.
- **Bẫy:** "`ConcurrentHashMap` khoá cả map mỗi lần ghi." Nó chỉ khoá một bucket.
