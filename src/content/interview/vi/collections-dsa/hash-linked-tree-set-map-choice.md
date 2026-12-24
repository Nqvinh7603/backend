---
title: "HashSet/HashMap, LinkedHashSet/LinkedHashMap và TreeSet/TreeMap khác nhau thế nào, chọn cái nào?"
level: junior
access: pro
order: 150
subtopic: choose-collection
tags: [collections, set, map]
posts: [java-collections-list-set-map, treemap-comparator-va-iterator, cay-va-heap-cho-phong-van]
related: [equals-hashcode-contract, hashmap-internals, comparable-vs-comparator, lru-cache-linkedhashmap]
quiz:
  question: "Cần map từ thời điểm sang sự kiện; sự kiện được chèn không theo thứ tự thời gian, và hay hỏi mọi sự kiện từ 9h đến 10h. Chọn gì?"
  options:
    - "`HashMap`, vì tra cứu O(1) luôn nhanh nhất"
    - "`TreeMap` với `subMap(from, to)` trên khoá đã sắp"
    - "`LinkedHashMap`, vì chỉ cần giữ thứ tự là đủ"
    - "`HashSet` chứa các cặp thời điểm–sự kiện đã gộp"
  answer: 1
  why: "`TreeMap` giữ khoá đã sắp nên truy vấn khoảng chỉ tốn O(log n + k). `LinkedHashMap` chỉ nhớ thứ tự chèn, không sắp theo khoá, còn `HashMap` phải quét toàn bộ."
  wrong:
    - "O(1) chỉ đúng khi tra một khoá cụ thể. Hỏi theo khoảng thì `HashMap` phải quét toàn bộ entry."
    - "`LinkedHashMap` giữ thứ tự chèn, mà sự kiện được chèn không theo thời gian, nên thứ tự đó vô dụng cho khoảng 9h đến 10h."
    - "`HashSet` không có thứ tự và cũng không tra theo thời điểm được; hỏi khoảng vẫn phải quét hết."
---

## Trả lời ngắn

**`Hash*`**: **O(1), không thứ tự**. **`Linked*`**: như Hash nhưng **giữ thứ tự chèn**. **`Tree*`**: **O(log n), sắp theo khoá**, hỏi được theo khoảng.

```mermaid
flowchart TD
  N["Cần Map hoặc Set"] --> O{"Cần thứ tự gì?"}
  O -->|"Không cần"| H["HashMap / HashSet<br/>O(1) trung bình"]
  O -->|"Thứ tự chèn"| L["LinkedHashMap<br/>LinkedHashSet"]
  O -->|"Sắp theo khoá, range"| T["TreeMap / TreeSet<br/>O(log n)"]
```

**3 ý phải nói:**

1. Mặc định `HashMap`, `HashSet`.
2. Cần giữ thứ tự chèn: `LinkedHashMap`.
3. Cần sắp xếp hoặc hỏi khoảng: `TreeMap`.

## 1. Ba loại khác nhau thế nào?

Giống ba kiểu tủ đồ: `Hash` là tủ nhiều ngăn đánh mã, lấy cực nhanh nhưng không theo thứ tự; `Linked` ghi thêm sổ thứ tự cất vào; `Tree` xếp ngăn theo bảng chữ cái.

| Loại | Tốc độ | Thứ tự |
|---|---|---|
| `HashMap` | O(1) trung bình | không có |
| `LinkedHashMap` | O(1) | thứ tự chèn (hoặc truy cập) |
| `TreeMap` | O(log n) | sắp theo khoá |

## 2. Khi nào `TreeMap` hơn `HashMap` rồi sort?

Khi cần hỏi theo khoảng nhiều lần, ví dụ "mọi sự kiện từ 9h đến 10h": `TreeMap.subMap(from, to)` chỉ tốn O(log n + k), còn `HashMap` phải quét hết.

```java
TreeMap<LocalTime, Event> byTime = new TreeMap<>();
byTime.subMap(LocalTime.of(9, 0), LocalTime.of(10, 0));   // các sự kiện 9h–10h
byTime.floorKey(LocalTime.of(9, 30));                     // khoá gần nhất ≤ 9h30
```

## 3. Giao hai danh sách cho nhanh?

Đưa một danh sách vào `HashSet`, rồi `list.retainAll(set)` trên danh sách kia: O(n + m) thay vì O(n × m). Gọi ngược `set.retainAll(list)` vẫn là O(n × m).

## Câu hỏi nối tiếp

- **`LinkedHashMap` dùng làm gì nữa?** Làm LRU cache với chế độ thứ tự truy cập.
- **`TreeMap` cho key `null` không?** Không với thứ tự tự nhiên, vì phải so sánh key.
- **Bẫy:** "`LinkedHashMap` sắp xếp theo khoá." Nó chỉ nhớ thứ tự chèn, không sắp.
