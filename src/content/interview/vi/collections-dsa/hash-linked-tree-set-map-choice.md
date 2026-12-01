---
title: "HashSet/HashMap, LinkedHashSet/LinkedHashMap và TreeSet/TreeMap khác nhau thế nào, chọn cái nào?"
level: junior
access: free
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
---

## Trả lời ngắn

**`Hash*`** là bảng băm: **O(1) trung bình, không thứ tự**. **`Linked*`** thêm linked list để **giữ thứ tự chèn** (hoặc truy cập). **`Tree*`** là cây đỏ-đen: **O(log n), sắp theo khoá**, có truy vấn khoảng.

```mermaid
flowchart TD
  N["Cần Map hoặc Set"] --> O{"Cần thứ tự gì?"}
  O -->|"Không cần"| H["HashMap / HashSet<br/>O(1) trung bình"]
  O -->|"Thứ tự chèn"| L["LinkedHashMap<br/>LinkedHashSet"]
  O -->|"Sắp theo khoá, range"| T["TreeMap / TreeSet<br/>O(log n)"]
```

**3 ý phải nói:**

1. **Hash**: nhanh, không thứ tự; **Linked**: giữ **thứ tự chèn**; **Tree**: **sắp theo khoá**, O(log n).
2. Mặc định **`HashMap`/`HashSet`**, chỉ đổi khi cần thứ tự.
3. **`TreeMap`** khi dữ liệu đổi liên tục và cần **range query**; `contains` nhiều lần trên `List` là **O(n·m)**, chuyển sang **`HashSet`** để còn O(n + m).

## 1. Ba loại khác nhau thế nào?

| Tiêu chí | `HashMap` | `LinkedHashMap` | `TreeMap` |
|---|---|---|---|
| Cấu trúc | bảng băm | bảng băm + linked list | cây đỏ-đen |
| get/put | O(1) trung bình | O(1) trung bình | O(log n) |
| Thứ tự | không đảm bảo | chèn hoặc truy cập | theo khoá |
| So sánh khoá | `hashCode` + `equals` | như HashMap | `compareTo`/`compare` |
| Key `null` | 1 cái | 1 cái | không (mặc định) |

`HashSet`, `LinkedHashSet`, `TreeSet` thực chất bọc map tương ứng: phần tử là key, value là một object giả dùng chung.

```java
List<String> in = List.of("C", "A", "B");
new HashSet<>(in);        // [A, B, C] hoặc thứ tự khác: không đảm bảo
new LinkedHashSet<>(in);  // [C, A, B] (thứ tự chèn)
new TreeSet<>(in);        // [A, B, C] (sắp theo khoá)
```

## 2. Ví dụ dùng từng loại?

- **`HashMap`**: đếm tần suất, cache tra cứu theo id.
- **`LinkedHashMap`**: giữ thứ tự field JSON, LRU cache (thứ tự truy cập).
- **`TreeMap`**: leaderboard, bảng giá theo bậc, lịch theo thời gian, tìm khoảng IP.

## 3. Khi nào `TreeMap` hơn `HashMap` rồi sort?

`TreeMap` (`NavigableMap`) đáng khi dữ liệu **đổi liên tục** và cần truy vấn theo thứ tự **nhiều lần**: `floorKey`, `ceilingKey`, `headMap`, `subMap`.

```java
var prices = new TreeSet<>(List.of(1, 3, 5, 7, 9));
prices.subSet(3, 8);   // [3, 5, 7]  (từ 3, tới trước 8)
prices.headSet(5);     // [1, 3]
prices.floor(6);       // 5 (lớn nhất ≤ 6)
```

Build một lần, đọc theo thứ tự một lần thì `HashMap` + sort O(n log n) thường nhanh hơn: mỗi thao tác cây tốn nhiều cache miss.

## 4. Giao và hiệu hai danh sách cho nhanh?

```java
Set<Long> b = new HashSet<>(listB);
List<Long> both  = listA.stream().filter(b::contains).toList();        // giao
List<Long> onlyA = listA.stream().filter(x -> !b.contains(x)).toList(); // hiệu
```

**Bẫy**: `listA.retainAll(listB)` hay `removeAll` với `listB` là `ArrayList` thì mỗi `contains` O(n), tổng **O(n·m)**. Chuyển bên tra cứu sang `HashSet` để còn **O(n + m)**.

## Câu hỏi nối tiếp

- **`TreeSet` xác định trùng bằng gì?** `compareTo`/`compare`, không dùng `equals`.
- **Đưa object của mình vào thì cần gì?** `Hash*` cần `equals` + `hashCode` nhất quán; `Tree*` cần `Comparable` hoặc truyền `Comparator`, thiếu thì `ClassCastException` ngay lần thêm đầu.
- **`TreeMap` có nhận key `null` không?** Không với thứ tự tự nhiên (`NullPointerException`); value `null` thì được.
- **Cần map có thứ tự cho nhiều thread?** `ConcurrentSkipListMap`/`ConcurrentSkipListSet`, đừng bọc `TreeMap` bằng `synchronizedMap`.
- **`LinkedHashMap` làm LRU thế nào?** Bật thứ tự truy cập (`accessOrder = true`) và override `removeEldestEntry`.
- **Bẫy:** "`HashMap` duyệt theo thứ tự chèn." Đôi khi trông như vậy với số nhỏ, nhưng không được đảm bảo và đổi khi resize.
