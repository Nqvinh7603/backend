---
title: "ConcurrentHashMap (Java 8+) đảm bảo thread-safe bên trong như thế nào?"
level: senior
access: pro
order: 530
subtopic: concurrent-collections
tags: [concurrency, concurrenthashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [hashmap-internals, thread-safe-collections-java, map-compute-merge-methods]
---

## Trả lời ngắn

**Đọc không khoá**, **ghi khoá theo từng bucket**: bucket rỗng thì chèn bằng **CAS**, bucket đã có node thì `synchronized` trên node đầu của bucket đó. Hai thread chỉ chặn nhau khi trúng cùng một bucket.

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

## Tóm tắt

- Đọc: volatile read, không khoá.
- Ghi: CAS cho bucket rỗng, `synchronized` trên node đầu cho bucket có dữ liệu.
- Resize do nhiều thread cùng làm; `size` đếm phân tán kiểu `LongAdder`.
- `compute`/`merge` nguyên tử, nhưng hàm truyền vào phải ngắn.
- Cấm `null` để `get` không mơ hồ.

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
