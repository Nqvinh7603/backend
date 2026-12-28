---
title: "getOrDefault, putIfAbsent, computeIfAbsent và merge khác nhau thế nào?"
level: mid
access: pro
order: 320
subtopic: hashmap-inside
tier: extended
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
  wrong:
    - "Có khác: `new ArrayList<>()` trong `putIfAbsent` luôn chạy, và hai method trả về giá trị khác nhau khi thiếu key."
    - "Ngược lại: khi thiếu key, `putIfAbsent` trả `null`, còn `computeIfAbsent` trả list vừa tạo."
    - "Lambda của `computeIfAbsent` chỉ được gọi khi thiếu key; key đã có thì không tạo gì."
---

## Trả lời ngắn

Bốn method khác nhau ở chỗ có ghi vào map không và giá trị được tạo lúc nào.

| Bạn cần | Dùng |
|---|---|
| Chỉ đọc, thiếu key thì trả mặc định | `getOrDefault` |
| Ghi một giá trị đã có sẵn | `putIfAbsent` |
| Tạo giá trị khi thiếu key (multimap, cache) | `computeIfAbsent` |
| Gộp với giá trị cũ (đếm, cộng dồn) | `merge` |

**3 ý phải nói:**

1. `getOrDefault` chỉ đọc, không ghi.
2. `computeIfAbsent` chỉ tạo giá trị khi thiếu key.
3. `merge` gộp với giá trị cũ, hợp để đếm.

## 1. Đếm từ bằng `merge`, gom nhóm bằng `computeIfAbsent`

Đếm từ trong câu "java redis java": lần đầu gặp `java`, `merge` ghi 1; lần sau nó gọi `Integer.sum(1, 1)` và ghi 2. Không cần `if (containsKey)`.

```java
map.getOrDefault("a", 0);                                // đọc, không ghi
map.computeIfAbsent(dept, k -> new ArrayList<>()).add(e); // multimap một dòng
counts.merge(word, 1, Integer::sum);                     // đếm số lần xuất hiện
```

Dòng giữa gom nhân viên theo phòng. Phòng chưa có list thì tạo, có rồi thì lấy list cũ, sau đó `add` luôn.

## 2. `putIfAbsent` tạo list mới dù key đã có

Java tính đối số trước khi gọi method, nên `new ArrayList<>()` trong `putIfAbsent(k, new ArrayList<>())` chạy ở mọi lần gọi, key có sẵn thì list đó bị bỏ đi. `computeIfAbsent` nhận một lambda và chỉ gọi khi thiếu key.

Giá trị trả về cũng khác. Key chưa có thì `putIfAbsent` trả `null`, nên nối `.add(e)` ngay sau nó sẽ ném `NullPointerException`. `computeIfAbsent` trả về list vừa tạo.

## 3. Hàm truyền vào không được sửa chính map đó

Từ Java 9, `HashMap` phát hiện hàm của `computeIfAbsent` thêm bớt entry trong map đang gọi và ném `ConcurrentModificationException`. Hàm của `compute` hay `merge` mà trả `null` thì entry bị xoá.

Trên `ConcurrentHashMap`, `computeIfAbsent` và `merge` chạy nguyên tử. Thread khác ghi vào cùng bucket có thể phải chờ, nên đừng gọi HTTP hay query database trong hàm đó.

## Câu hỏi nối tiếp

- **`getOrDefault` có thêm key không?** Không, map giữ nguyên.
- **Đếm từ bằng stream?** `groupingBy(w -> w, counting())` cũng được, nhưng `merge` hợp khi đếm dần.
- **Bẫy:** Viết `putIfAbsent(id, loadFromDb(id))` thì lần nào cũng query database, kể cả khi map đã có `id`.
