---
title: "getOrDefault, putIfAbsent, computeIfAbsent và merge khác nhau thế nào?"
level: mid
access: free
order: 140
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
---

## Trả lời ngắn

`getOrDefault` chỉ đọc, trả giá trị mặc định nếu thiếu key, không sửa map. `putIfAbsent` ghi một giá trị **đã tạo sẵn** nếu key chưa có. `computeIfAbsent` chỉ gọi hàm tạo giá trị **khi thiếu** key — hợp cho multimap và cache. `merge` gộp giá trị mới với giá trị cũ bằng một hàm — hợp cho đếm và cộng dồn.

## Giải thích sâu

```java
Map<String, Integer> count = new HashMap<>();
for (String w : words) count.merge(w, 1, Integer::sum);       // đếm tần suất

Map<String, List<Order>> byCustomer = new HashMap<>();
for (Order o : orders)
    byCustomer.computeIfAbsent(o.customerId(), k -> new ArrayList<>()).add(o);

int n = count.getOrDefault("java", 0);                         // chỉ đọc
cache.putIfAbsent(key, expensive());   // expensive() LUÔN chạy, kể cả khi đã có key
```

| Method | Ghi map? | Giá trị tạo khi nào | Trả về |
|---|---|---|---|
| `getOrDefault` | không | — | value hoặc default |
| `putIfAbsent` | nếu thiếu | trước khi gọi | value cũ hoặc `null` |
| `computeIfAbsent` | nếu thiếu | chỉ khi thiếu | value hiện tại |
| `merge` | luôn | hàm gộp khi đã có | value mới |

### Chi tiết dễ sai

- Hàm trong `computeIfAbsent` trả `null` thì **không** thêm entry. Hàm trong `merge`/`compute` trả `null` thì **xoá** entry.
- Với `HashMap`, key có value `null` bị coi như vắng mặt trong `putIfAbsent` và `computeIfAbsent`, nhưng `getOrDefault` vẫn trả `null` vì key tồn tại.
- Trên `ConcurrentHashMap`, các method này **nguyên tử** — thay thế mẫu "check-then-act" `if (!map.containsKey(k)) map.put(k, v)` vốn race.
- Không được sửa chính map đó bên trong hàm truyền vào: `HashMap` ném `ConcurrentModificationException`, `ConcurrentHashMap` có thể ném `IllegalStateException` hoặc deadlock.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ thật: gom đơn hàng theo khách, đếm request theo IP, cache cục bộ với `computeIfAbsent`.
- Senior: trên `ConcurrentHashMap`, hàm trong `computeIfAbsent` chạy khi giữ lock của bucket, nên phải ngắn, không gọi DB/HTTP.
- **Hiểu lầm thường gặp:** `putIfAbsent(k, create())` lười như `computeIfAbsent`. Đối số luôn được tính trước, nên `create()` luôn chạy.
