---
title: "ConcurrentHashMap (Java 8+) đảm bảo thread-safe bên trong như thế nào?"
level: senior
access: pro
order: 220
tags: [concurrency, concurrenthashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [hashmap-internals, thread-safe-collections-java, map-compute-merge-methods]
---

## Trả lời ngắn

Đọc không khoá: phần tử bảng được đọc bằng volatile read nên luôn thấy node đã publish đầy đủ. Ghi vào bucket rỗng dùng CAS; ghi vào bucket đã có node thì `synchronized` trên node đầu của bucket đó, nên hai thread chỉ chặn nhau khi trúng cùng bucket. Resize được nhiều thread cùng làm, và `size` được đếm phân tán kiểu `LongAdder`.

## Giải thích sâu

### Java 7 và Java 8

Java 7 chia map thành các `Segment` (mặc định 16), mỗi segment là một `ReentrantLock` bọc một hash table nhỏ — mức đồng thời bị giới hạn bởi số segment. Java 8 bỏ segment, dùng cùng cấu trúc bucket như `HashMap` (kể cả treeify) và khoá mịn tới từng bucket.

### Các cơ chế chính

- **put**: tính hash → nếu table chưa khởi tạo thì khởi tạo bằng CAS → bucket rỗng: `casTabAt` → bucket là `ForwardingNode` (đang resize): giúp chuyển dữ liệu → còn lại: `synchronized (head)` rồi chèn.
- **Resize hợp tác**: table mới gấp đôi; các thread chia nhau từng dải bucket (`transferIndex`), bucket đã chuyển được đánh dấu `ForwardingNode` để `get` biết tìm ở bảng mới.
- **size**: `baseCount` cộng mảng `CounterCell` — giảm tranh chấp CAS trên một biến; kết quả chỉ là ước lượng khi đang ghi.
- **Thao tác nguyên tử**: `compute`, `computeIfAbsent`, `merge` chạy trong khoá của bucket. Hàm truyền vào phải ngắn, không I/O, không sửa chính map (có thể ném `IllegalStateException: Recursive update`).
- **Cấm `null`**: để `get` trả `null` chỉ có một nghĩa là "không có key"; với map concurrent không thể `containsKey` rồi `get` một cách nguyên tử để phân biệt.

### Hệ quả khi dùng

- Iterator weakly consistent: không ném CME, có thể thấy hoặc không thấy thay đổi đang diễn ra.
- Các thao tác bulk (`forEach`, `reduce`, `search` với `parallelismThreshold`) chạy song song trên common pool.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao `computeIfAbsent` gọi API ngoài làm nghẽn hệ thống? Mọi thread trúng bucket đó bị chặn trong lúc chờ I/O; nên dùng cache như Caffeine với async loading.
- Ý ghi điểm: hot key (một key bị ghi liên tục) vẫn là điểm nghẽn — dùng `LongAdder` làm value thay vì `merge` trên `Long`.
- **Hiểu lầm thường gặp:** `ConcurrentHashMap` Java 8 vẫn dùng segment lock. Segment chỉ còn trong code để tương thích serialization.
