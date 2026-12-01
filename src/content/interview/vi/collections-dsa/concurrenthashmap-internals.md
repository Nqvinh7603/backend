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
    - "Cả hai phải chờ bộ đếm `size()` cập nhật xong mới được trả về"
    - "Chạy song song: chỉ khoá node đầu bucket, hoặc CAS bucket rỗng"
  answer: 3
  why: "Từ Java 8, ghi chỉ khoá node đầu của bucket (hoặc CAS vào bucket rỗng), nên khác bucket thì không chặn nhau. Segment cố định là thiết kế của Java 7, đã bị bỏ."
---

## Trả lời ngắn

**Đọc không khoá**, **ghi khoá theo từng bucket**: bucket rỗng thì chèn bằng **CAS**, có node thì **`synchronized` trên node đầu**. Hai thread chỉ chặn nhau khi trúng cùng một bucket.

```mermaid
flowchart TD
  P["put(k, v)"] --> H["hash → bucket"]
  H --> E{"Bucket rỗng?"}
  E -->|"Có"| C["CAS chèn node"]
  E -->|"Không"| S["synchronized<br/>node đầu bucket"]
  G["get(k)"] -->|"volatile read"| R["Đọc, không khoá"]
```

**3 ý phải nói:**

1. **Đọc**: volatile read, không khoá; **ghi**: **CAS** cho bucket rỗng, **`synchronized` trên node đầu** cho bucket có dữ liệu.
2. **Resize** do nhiều thread cùng làm; **`size`** đếm phân tán kiểu **`LongAdder`**, chỉ ước lượng khi đang ghi.
3. **`compute`/`merge`** nguyên tử nhưng hàm truyền vào phải **ngắn**; **cấm `null`** để `get` không mơ hồ.

## 1. Java 7 và Java 8 khác nhau thế nào?

| Tiêu chí | Java 7 | Java 8+ |
|---|---|---|
| Đơn vị khoá | `Segment` (mặc định 16), mỗi cái là một `ReentrantLock` | Từng bucket |
| Mức đồng thời tối đa | Bằng số segment | Gần bằng số bucket |
| Cấu trúc | Mỗi segment là một hash table nhỏ | Giống `HashMap`, kể cả treeify |

Segment ở Java 8 chỉ còn trong code để tương thích serialization.

## 2. `get` vì sao không cần khoá?

Phần tử của bảng được đọc bằng **volatile read**. Node được publish đầy đủ trước khi gắn vào bảng, nên thread đọc luôn thấy một node hoàn chỉnh, không thấy object "nửa vời".

## 3. `put` chạy ra sao?

1. Tính hash. Bảng chưa có thì khởi tạo bằng **CAS**.
2. Bucket rỗng: chèn bằng CAS (`casTabAt`), không khoá.
3. Bucket đang được chuyển sang bảng mới (`ForwardingNode`): **giúp resize** trước.
4. Còn lại: `synchronized (node đầu)` rồi chèn vào list hoặc cây.

```java
map.put("a", 1);                       // bucket rỗng: CAS
map.merge("a", 1, Integer::sum);       // nguyên tử, chạy trong khoá của bucket
map.computeIfAbsent(k, key -> load()); // load() phải ngắn, không I/O
```

## 4. Vì sao không cho `null`?

Để `get` trả `null` chỉ có **một nghĩa**: không có key. Với map đồng thời, không thể `containsKey` rồi `get` một cách nguyên tử để phân biệt "không có" với "có, giá trị null".

## Câu hỏi nối tiếp

- **Vì sao `computeIfAbsent` gọi API ngoài làm nghẽn cả hệ thống?** Mọi thread trúng bucket đó bị chặn trong lúc chờ I/O. Dùng cache như Caffeine với async loading.
- **Một key bị ghi liên tục thì sao?** Hot key vẫn là điểm nghẽn; dùng `LongAdder` làm value thay vì `merge` trên `Long`.
- **`size()` có chính xác không?** Chỉ là ước lượng khi đang có ghi.
- **Bẫy:** "Java 8 vẫn dùng segment lock." Không, khoá đã xuống từng bucket.

::::deep[Bên trong: resize hợp tác, bộ đếm size, iterator và thao tác bulk]
- **Resize hợp tác**: bảng mới gấp đôi. Các thread chia nhau từng dải bucket qua `transferIndex`. Bucket đã chuyển xong được đánh dấu `ForwardingNode`, nên `get` biết sang bảng mới để tìm.
- **size**: `baseCount` cộng mảng `CounterCell`. Thread tranh nhau thì cộng vào cell riêng thay vì CAS liên tục trên một biến, giống `LongAdder`.
- **Hàm trong `compute`/`computeIfAbsent`/`merge`**: chạy khi đang giữ khoá bucket. Không I/O, không sửa chính map: sửa đệ quy có thể ném `IllegalStateException: Recursive update`.
- **Iterator weakly consistent**: không ném `ConcurrentModificationException`, có thể thấy hoặc không thấy thay đổi đang diễn ra.
- **Bulk** (`forEach`, `reduce`, `search` với `parallelismThreshold`): chạy song song trên common pool.
::::
