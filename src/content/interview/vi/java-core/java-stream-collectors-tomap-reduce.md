---
title: "Collectors.toMap gặp key trùng thì sao? reduce và collect, toList() khác nhau thế nào?"
level: mid
access: pro
order: 1080
tags: [stream, collectors]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, parallel-stream-and-stream-performance]
---

## Trả lời ngắn

`Collectors.toMap(k, v)` ném `IllegalStateException: Duplicate key` khi hai phần tử cùng key; muốn xử lý thì truyền hàm merge (tham số thứ ba), và tham số thứ tư để chọn loại map. `reduce` gộp bất biến (immutable) các phần tử thành một giá trị, còn `collect` gộp vào một container mutable như `List`, `Map`, `StringBuilder`. `Stream.toList()` (Java 16) trả về list không sửa được, khác `Collectors.toList()` hiện trả `ArrayList` sửa được.

## Giải thích sâu

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a.updatedAt().isAfter(b.updatedAt()) ? a : b,  // merge
             LinkedHashMap::new));                                     // giữ thứ tự

Map<Status, List<Order>> grouped = orders.stream()
    .collect(Collectors.groupingBy(Order::status));   // nhiều phần tử/key: dùng groupingBy

BigDecimal total = orders.stream().map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add);         // reduce: giá trị bất biến
```

Lưu ý: `toMap` cũng ném `NullPointerException` nếu value là `null` (do dùng `Map.merge`).

### reduce hay collect
Dùng `reduce` cho phép gộp kết hợp được trên giá trị bất biến (tổng, max). Dùng `reduce` để nối chuỗi hoặc thêm vào list sẽ tạo object mới ở mỗi bước, O(n²); việc đó là của `collect(Collectors.joining())` hoặc `toList()`.

### Thay hàng loạt collect(toList()) bằng toList() có an toàn?
Không hoàn toàn. `toList()` trả list unmodifiable (gọi `add`/`sort` ném `UnsupportedOperationException`) và cho phép phần tử `null` (khác `List.copyOf`). Code nào sau đó sửa list sẽ hỏng lúc runtime, nên phải rà soát chỗ dùng hoặc chạy test trước khi thay.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: hỏi lại "key trùng là lỗi dữ liệu hay trường hợp hợp lệ?" trước khi chọn merge function; đôi khi ném exception mới là đúng.
- Nối tiếp: `groupingBy` với downstream collector (`counting()`, `mapping()`, `summingLong()`).
- `Collectors.toMap` mặc định trả `HashMap`, không đảm bảo thứ tự.
- **Hiểu lầm thường gặp:** `Collectors.toList()` luôn trả `ArrayList`. Spec không cam kết kiểu, chỉ triển khai hiện tại là vậy.
