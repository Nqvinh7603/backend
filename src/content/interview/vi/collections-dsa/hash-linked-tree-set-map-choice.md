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
  question: "Cần map từ thời điểm sang sự kiện; sự kiện được chèn không theo thứ tự thời gian, và hay hỏi mọi sự kiện từ 9h tới trước 10h. Chọn gì?"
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

Nhóm `Hash*` nhanh nhất, O(1) nhưng không giữ thứ tự. `Linked*` cũng O(1) và nhớ thứ tự chèn. `Tree*` tốn O(log n), đổi lại key luôn được sắp và hỏi được theo khoảng.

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

## 1. Thứ tự key trong `HashMap`, `LinkedHashMap` và `TreeMap`

Chèn `lan`, `binh`, `an` rồi in các key. `HashMap` in `[lan, an, binh]`, thứ tự do hash quyết định và có thể đổi khi table giãn. `LinkedHashMap` in `[lan, binh, an]`, đúng thứ tự chèn, vì các entry được nối thành danh sách. `TreeMap` in `[an, binh, lan]`, vì nó giữ key trong cây đỏ-đen.

Ba loại `Set` cũng vậy, vì bên trong là `Map` tương ứng.

Cứ dùng `HashMap` trước. JSON phải đúng thứ tự đã thêm thì đổi sang `LinkedHashMap`.

## 2. Truy vấn theo khoảng với `TreeMap`

Cần mọi sự kiện từ 9h tới trước 10h thì `HashMap` phải quét hết. `TreeMap` đi thẳng tới 9h rồi đọc tới 10h, tốn O(log n + k) với k là số sự kiện lấy ra:

```java
TreeMap<LocalTime, Event> byTime = new TreeMap<>();
byTime.subMap(LocalTime.of(9, 0), LocalTime.of(10, 0));   // 9h ≤ giờ < 10h
byTime.floorKey(LocalTime.of(9, 30));                     // khoá gần nhất ≤ 9h30
```

`subMap(from, to)` bỏ mốc cuối; muốn lấy cả 10h thì gọi `subMap(from, true, to, true)`. Chỉ in danh sách đã sắp một lần thì `HashMap` rồi sort là đủ.

## 3. Tìm phần tử chung bằng `retainAll`

Tìm user có trong cả hai danh sách n và m phần tử. Đưa một cái vào `HashSet` rồi gọi `list.retainAll(set)` trên cái kia: mỗi phần tử hỏi set O(1), tổng O(n + m).

Gọi `set.retainAll(list)` thì mỗi phần tử của set phải dò cả list, thành O(n × m).

## Câu hỏi nối tiếp

- **`LinkedHashMap` dùng làm gì nữa?** Làm LRU cache với chế độ thứ tự truy cập.
- **`TreeMap` cho key `null` không?** Không với thứ tự tự nhiên, vì phải so sánh key.
- **Bẫy:** Dùng `LinkedHashMap` để có key tăng dần thì chỉ đúng khi dữ liệu tình cờ được chèn theo thứ tự đó. Muốn sắp thì dùng `TreeMap`.
