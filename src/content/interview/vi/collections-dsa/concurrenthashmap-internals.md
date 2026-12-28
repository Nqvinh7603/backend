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

Đọc không khoá. Ghi chỉ khoá đúng một bucket: bucket rỗng thì chèn bằng CAS, có sẵn node thì khoá node đầu.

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

## 1. Java 8 khoá từng bucket thay cho 16 segment của Java 7

Java 7 chia map thành các `Segment`, mặc định 16, mỗi segment một khoá. Hai thread ghi vào hai key khác nhau vẫn phải chờ nhau nếu chúng rơi vào cùng segment, và cùng lúc nhiều nhất 16 thread ghi được.

Từ Java 8, khoá nằm ở từng bucket. Table càng lớn thì càng nhiều thread ghi song song được.

## 2. `put` dùng CAS cho bucket rỗng, `synchronized` cho bucket có node

Thread tính hash để tìm bucket rồi gặp một trong ba trường hợp:

- Bucket rỗng: chèn bằng CAS (compare-and-swap, chỉ ghi nếu chưa ai đổi), không khoá.
- Map đang resize: thread giúp chuyển dữ liệu sang table mới rồi mới ghi.
- Bucket có node: `synchronized` trên node đầu rồi chèn.

Đếm hay tạo giá trị khi thiếu thì gọi method có sẵn, vì `get` rồi `put` là hai bước và thread khác chen vào giữa được:

```java
map.merge("a", 1, Integer::sum);         // cộng dồn nguyên tử
map.computeIfAbsent(k, key -> load());   // load() phải ngắn, không gọi mạng
```

## 3. `ConcurrentHashMap` cấm `null` để `get` chỉ có một nghĩa

`get` trả `null` tức là không có key. Nếu cho lưu `null`, bạn phải gọi thêm `containsKey` để phân biệt, mà giữa hai lời gọi thread khác có thể đã xoá hoặc thêm key đó.

## Câu hỏi nối tiếp

- **`size()` có chính xác không?** Bộ đếm chia thành nhiều ô kiểu `LongAdder`, nên chỉ là ước lượng khi đang có thread ghi.
- **Vì sao `computeIfAbsent` gọi API chậm là nguy hiểm?** Nó giữ khoá bucket, thread khác ghi vào cùng bucket phải chờ.
- **Bẫy:** Dùng `ConcurrentHashMap` rồi vẫn viết `map.put(k, map.get(k) + 1)`. Từng lệnh thread-safe nhưng cả cụm thì không, hai thread cùng đếm là mất một lần cộng.
