---
title: "Collections Framework trong Java gồm những gì? List, Set, Map, Queue khác nhau thế nào?"
level: junior
access: free
order: 110
subtopic: choose-collection
tags: [collections, list, set, map, queue]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, hash-linked-tree-set-map-choice, stack-queue-arraydeque, array-vs-arraylist]
quiz:
  question: "Bạn viết method `void process(Collection<?> c)` rồi truyền vào một `HashMap`. Chuyện gì xảy ra?"
  options:
    - "Chạy được, method duyệt các cặp key–value"
    - "Lỗi biên dịch: `Map` không phải là `Collection`"
    - "Chạy được, method chỉ duyệt các key"
    - "Biên dịch được nhưng ném `ClassCastException` khi chạy"
  answer: 1
  why: "`Map` là một nhánh riêng, không kế thừa `Collection`; muốn duyệt thì truyền `keySet()`, `values()` hoặc `entrySet()`. Kiểu được kiểm lúc biên dịch nên lỗi không đợi tới runtime."
---

## Trả lời ngắn

**Collections Framework** là bộ **interface + class trong `java.util`** để chứa một nhóm object: **`List`** (có thứ tự, cho trùng), **`Set`** (không trùng), **`Queue`/`Deque`** (theo thứ tự xử lý), **`Map`** (key → value). Chọn theo **thao tác gọi nhiều nhất**.

```mermaid
flowchart TD
  N["Thao tác gọi nhiều nhất?"] -->|"duyệt, theo index"| L["ArrayList"]
  N -->|"đã có chưa?"| S["HashSet"]
  N -->|"tra theo key, đếm"| M["HashMap"]
  N -->|"hàng đợi, stack"| D["ArrayDeque"]
  N -->|"nhỏ nhất trước"| P["PriorityQueue"]
```

**3 ý phải nói:**

1. Framework = **interface + cài đặt** trong `java.util`; viết code **theo interface**.
2. **`List`** có index, **`Set`** không trùng, **`Queue`** lấy theo thứ tự xử lý, **`Map`** key → value và **không phải `Collection`**.
3. Chọn theo **thao tác gọi nhiều nhất**, không theo thói quen.

## 1. Vì sao cần nó thay vì mảng?

- **Mảng** có kích thước cố định, không có method tiện ích, tự viết tìm/xoá/sắp xếp.
- **Collection** tự giãn, có sẵn `add`, `remove`, `contains`, sắp xếp, duyệt.
- Code viết theo **interface** (`List<User>`) nên đổi cài đặt (`ArrayList` → `LinkedList`) không phải sửa chỗ dùng.

## 2. Cây kế thừa trông thế nào?

```text
Iterable
└── Collection
    ├── List   → ArrayList, LinkedList
    ├── Set    → HashSet, LinkedHashSet, TreeSet
    └── Queue  → ArrayDeque, PriorityQueue, LinkedList
Map (nhánh riêng) → HashMap, LinkedHashMap, TreeMap
```

Từ Java 21 có thêm **`SequencedCollection`/`SequencedMap`** cho các loại có thứ tự rõ: `getFirst()`, `getLast()`, `reversed()`.

## 3. Bốn interface khác nhau thế nào?

| Interface | Thứ tự | Trùng | Truy cập | Cài đặt mặc định |
|---|---|---|---|---|
| `List` | theo vị trí | cho phép | theo index | `ArrayList` |
| `Set` | tuỳ cài đặt | không | `contains` | `HashSet` |
| `Queue`/`Deque` | FIFO, LIFO hoặc ưu tiên | cho phép | đầu/cuối | `ArrayDeque`, `PriorityQueue` |
| `Map` | tuỳ cài đặt | key không trùng | theo key | `HashMap` |

## 4. Chọn thế nào khi đi làm?

- **Danh sách để hiển thị, duyệt**: `ArrayList`.
- **Kiểm tra "đã có chưa" nhiều lần**: `HashSet`, không dùng `list.contains` trong vòng lặp.
- **Tra theo id, đếm tần suất**: `HashMap`.
- **Hàng đợi, stack**: `ArrayDeque`; **lấy phần tử nhỏ nhất trước**: `PriorityQueue`.
- **Cần thứ tự chèn hoặc sắp theo key**: `LinkedHashMap` / `TreeMap`.

## Câu hỏi nối tiếp

- **`Collection` và `Collections` khác gì?** `Collection` là interface gốc; `Collections` là class tiện ích (`sort`, `unmodifiableList`, `synchronizedMap`…).
- **`List.of` và `Arrays.asList` khác gì?** `List.of` bất biến và cấm `null`; `Arrays.asList` có kích thước cố định nhưng `set` được và ghi xuyên xuống mảng gốc.
- **Cần collection cho nhiều thread?** Dùng gói `java.util.concurrent` (`ConcurrentHashMap`, `CopyOnWriteArrayList`, `BlockingQueue`), không dùng `Vector`/`Hashtable`.
- **Bẫy:** "`Set` không có thứ tự." `HashSet` không đảm bảo thứ tự, nhưng `LinkedHashSet` giữ thứ tự chèn và `TreeSet` luôn sắp xếp.

::::deep[Lớp legacy, Stream và collection bất biến]
- `Vector`, `Stack`, `Hashtable` có từ Java 1.0, trước khi framework ra đời ở Java 1.2; mọi method `synchronized`. Code mới dùng `ArrayList`, `ArrayDeque`, `HashMap` hoặc bản concurrent.
- `stream().toList()` (Java 16+) trả list không sửa được; `Collectors.toList()` hiện trả `ArrayList` nhưng spec không hứa điều đó.
- `List.copyOf`, `Set.copyOf`, `Map.copyOf` tạo bản bất biến thật; `Collections.unmodifiableList` chỉ là view, list gốc đổi thì view đổi theo.
::::
