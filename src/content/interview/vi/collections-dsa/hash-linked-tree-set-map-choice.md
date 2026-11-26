---
title: "HashSet/HashMap, LinkedHashSet/LinkedHashMap và TreeSet/TreeMap khác nhau thế nào, chọn cái nào?"
level: junior
access: free
order: 50
tags: [collections, set, map]
posts: [java-collections-list-set-map, treemap-comparator-va-iterator, cay-va-heap-cho-phong-van]
related: [equals-hashcode-contract, hashmap-internals, comparable-vs-comparator, lru-cache-linkedhashmap]
---

## Trả lời ngắn

Bản `Hash*` dùng bảng băm: thao tác O(1) trung bình, không có thứ tự. Bản `Linked*` thêm doubly linked list để giữ thứ tự chèn (hoặc thứ tự truy cập), chi phí bộ nhớ cao hơn chút. Bản `Tree*` là cây đỏ-đen: O(log n), luôn sắp xếp theo `Comparable`/`Comparator`, có truy vấn khoảng. Mặc định chọn `HashMap`/`HashSet`, chỉ đổi khi cần thứ tự.

## Giải thích sâu

| | `HashMap` | `LinkedHashMap` | `TreeMap` |
|---|---|---|---|
| Cấu trúc | bảng băm | bảng băm + linked list | cây đỏ-đen |
| get/put | O(1) TB | O(1) TB | O(log n) |
| Thứ tự | không đảm bảo | chèn hoặc truy cập | theo khoá |
| So sánh khoá | `hashCode` + `equals` | như HashMap | `compareTo`/`compare` |
| null key | 1 cái | 1 cái | không (mặc định) |

`HashSet`, `LinkedHashSet`, `TreeSet` thực chất bọc map tương ứng.

### Khi nào TreeMap thay vì HashMap rồi sort

`TreeMap` (`NavigableMap`) đáng giá khi dữ liệu **thay đổi liên tục** và bạn cần truy vấn theo thứ tự nhiều lần: `floorKey`, `ceilingKey`, `headMap`, `subMap`. Ví dụ: bảng giá theo bậc, lịch theo thời gian, tìm khoảng IP. Nếu chỉ build một lần rồi đọc theo thứ tự một lần, `HashMap` + sort O(n log n) một lần thường nhanh hơn, vì mỗi thao tác cây tốn nhiều cache miss.

### Giao và hiệu hai danh sách

```java
Set<Long> b = new HashSet<>(listB);
List<Long> both = listA.stream().filter(b::contains).toList();   // giao
List<Long> onlyA = listA.stream().filter(x -> !b.contains(x)).toList(); // hiệu
```

Bẫy hiệu năng: gọi `listA.retainAll(listB)` hoặc `removeAll` với `listB` là `ArrayList` thì mỗi `contains` là O(n), tổng O(n·m). Chuyển bên tra cứu sang `HashSet` để còn O(n + m).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu ví dụ cụ thể cho từng loại: đếm tần suất (`HashMap`), giữ thứ tự field JSON (`LinkedHashMap`), leaderboard / range query (`TreeMap`).
- Hỏi tiếp: `TreeSet` dùng `compareTo` để xác định trùng, không dùng `equals`.
- **Hiểu lầm thường gặp:** `HashMap` duyệt theo thứ tự chèn. Đôi khi trông như vậy với số nhỏ, nhưng không được đảm bảo và thay đổi khi resize.
