---
title: "getOrDefault, putIfAbsent, computeIfAbsent và merge khác nhau thế nào?"
level: mid
access: free
order: 220
subtopic: hashmap-inside
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
---

## Trả lời ngắn

**`getOrDefault`** chỉ đọc, thiếu key thì trả mặc định, không sửa map. **`putIfAbsent`** ghi một giá trị **đã tạo sẵn** nếu key chưa có. **`computeIfAbsent`** chỉ gọi hàm tạo giá trị **khi thiếu key**, hợp cho multimap và cache. **`merge`** gộp giá trị mới với giá trị cũ bằng một hàm, hợp cho đếm và cộng dồn.

## 1. Mỗi method dùng thế nào?

```java
Map<String, Integer> count = new HashMap<>();
for (String w : words) count.merge(w, 1, Integer::sum);       // đếm tần suất

Map<String, List<Order>> byCustomer = new HashMap<>();
for (Order o : orders)
    byCustomer.computeIfAbsent(o.customerId(), k -> new ArrayList<>()).add(o);

int n = count.getOrDefault("java", 0);                         // chỉ đọc
cache.putIfAbsent(key, expensive());   // expensive() LUÔN chạy, kể cả khi đã có key
```

## 2. Khác nhau ở đâu?

| Method | Ghi map? | Giá trị tạo khi nào | Trả về |
|---|---|---|---|
| `getOrDefault` | không | không tạo | value hoặc default |
| `putIfAbsent` | nếu thiếu | trước khi gọi | value cũ hoặc `null` |
| `computeIfAbsent` | nếu thiếu | chỉ khi thiếu | value hiện tại |
| `merge` | luôn | hàm gộp khi đã có | value mới |

## 3. Chi tiết nào dễ sai?

- **Hàm trả `null`**: trong `computeIfAbsent` thì **không** thêm entry; trong `merge`/`compute` thì **xoá** entry.
- **Value `null` trong `HashMap`**: `putIfAbsent` và `computeIfAbsent` coi như vắng mặt, nhưng `getOrDefault` vẫn trả `null` vì key tồn tại.
- **Không sửa chính map đó** bên trong hàm truyền vào: `HashMap` ném `ConcurrentModificationException`, `ConcurrentHashMap` có thể ném `IllegalStateException` hoặc deadlock.

## 4. Trên `ConcurrentHashMap` thì sao?

- Các method này **nguyên tử** (atomic), thay mẫu "check-then-act" vốn có race:

```java
if (!map.containsKey(k)) map.put(k, v);   // race: hai thread cùng thấy thiếu
map.putIfAbsent(k, v);                    // nguyên tử
```

- Hàm trong `computeIfAbsent` chạy **khi đang giữ lock của bucket**: phải ngắn, không gọi DB/HTTP.

## Tóm tắt

- `getOrDefault`: đọc. `putIfAbsent`: ghi giá trị có sẵn. `computeIfAbsent`: tạo lười. `merge`: gộp.
- Multimap và cache: `computeIfAbsent`; đếm: `merge`.
- Hàm trả `null` có thể xoá entry.
- Trên CHM: nguyên tử, nhưng giữ hàm ngắn.

## Câu hỏi nối tiếp

- **Ví dụ thật?** Gom đơn hàng theo khách, đếm request theo IP, cache cục bộ với `computeIfAbsent`.
- **Vì sao không gọi DB trong `computeIfAbsent` của CHM?** Lock bucket bị giữ suốt lời gọi, các thread khác cùng bucket phải chờ.
- **Bẫy:** "`putIfAbsent(k, create())` lười như `computeIfAbsent`." Đối số luôn được tính trước, nên `create()` luôn chạy.
