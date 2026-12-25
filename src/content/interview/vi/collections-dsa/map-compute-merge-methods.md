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

Bốn method khác nhau ở hai chỗ: **có ghi vào map không** và **giá trị được tạo lúc nào**.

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

## 1. Mỗi method dùng thế nào?

Giống sổ điểm danh: `getOrDefault` chỉ nhìn; `putIfAbsent` ghi tên dù đã chuẩn bị sẵn giấy; `computeIfAbsent` chỉ lấy giấy khi chưa có tên; `merge` cộng thêm vào số cũ.

```java
map.getOrDefault("a", 0);                                // đọc, không ghi
map.computeIfAbsent(dept, k -> new ArrayList<>()).add(e); // multimap một dòng
counts.merge(word, 1, Integer::sum);                     // đếm số lần xuất hiện
```

## 2. `putIfAbsent` khác `computeIfAbsent` ở đâu?

- `putIfAbsent(k, new ArrayList<>())`: đối số được tính **trước khi gọi**, nên list luôn bị tạo dù key đã có.
- `computeIfAbsent(k, x -> new ArrayList<>())`: chỉ gọi hàm **khi thiếu key**, và trả về giá trị hiện tại.

## 3. Chi tiết nào dễ sai?

- Hàm trong `compute`/`merge` trả `null` thì entry **bị xoá**.
- Không sửa chính map bên trong hàm truyền vào.
- Trên `ConcurrentHashMap` các method này nguyên tử, nên hàm phải ngắn.

## Câu hỏi nối tiếp

- **`getOrDefault` có thêm key không?** Không, map giữ nguyên.
- **Đếm từ bằng stream?** `groupingBy(w -> w, counting())` cũng được, nhưng `merge` hợp khi đếm dần.
- **Bẫy:** "`putIfAbsent` chỉ tạo object khi thiếu key." Đối số luôn được tính trước, nên object luôn bị tạo.
