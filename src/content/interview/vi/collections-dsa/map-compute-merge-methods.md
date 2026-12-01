---
title: "getOrDefault, putIfAbsent, computeIfAbsent và merge khác nhau thế nào?"
level: mid
access: free
order: 320
subtopic: hashmap-inside
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
quiz:
  question: "`map.putIfAbsent(k, new ArrayList<>())` khác `map.computeIfAbsent(k, x -> new ArrayList<>())` ở điểm nào?"
  options:
    - "Không khác gì, chỉ là hai cách viết"
    - "`putIfAbsent` trả list mới, `computeIfAbsent` luôn trả `null`"
    - "`computeIfAbsent` tạo list mới kể cả khi key đã có"
    - "`putIfAbsent` luôn tạo list; `computeIfAbsent` chỉ tạo khi thiếu key"
  answer: 3
  why: "Đối số của `putIfAbsent` được tính trước khi gọi nên list luôn bị tạo; `computeIfAbsent` chỉ gọi hàm khi thiếu key. Nó còn trả giá trị hiện tại, nên viết multimap được trong một dòng."
---

## Trả lời ngắn

Bốn method khác nhau ở hai chỗ: **có ghi vào map không** và **giá trị được tạo lúc nào**.

| Bạn cần | Dùng |
|---|---|
| Chỉ đọc, thiếu key thì trả mặc định | `getOrDefault` |
| Ghi một giá trị đã có sẵn | `putIfAbsent` |
| Tạo giá trị khi thiếu key (multimap, cache) | `computeIfAbsent` |
| Gộp với giá trị cũ (đếm, cộng dồn) | `merge` |

**3 ý phải nói:**

1. **`getOrDefault`** chỉ đọc; **`putIfAbsent`** ghi giá trị **đã tạo sẵn**, nên đối số luôn bị tính.
2. **`computeIfAbsent`** chỉ gọi hàm **khi thiếu key**: hợp cho multimap và cache.
3. **`merge`** gộp với giá trị cũ để đếm, cộng dồn; trên `ConcurrentHashMap` các method này **nguyên tử**.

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

## Câu hỏi nối tiếp

- **Ví dụ thật?** Gom đơn hàng theo khách, đếm request theo IP, cache cục bộ với `computeIfAbsent`.
- **Vì sao không gọi DB trong `computeIfAbsent` của CHM?** Lock bucket bị giữ suốt lời gọi, các thread khác cùng bucket phải chờ.
- **Bẫy:** "`putIfAbsent(k, create())` lười như `computeIfAbsent`." Đối số luôn được tính trước, nên `create()` luôn chạy.
