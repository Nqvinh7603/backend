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
  wrong:
    - "`HashMap` không implement `Collection`, nên lời gọi không compile. Muốn duyệt cặp thì truyền `map.entrySet()`."
    - "Java không tự đổi map thành tập key. Phải tự truyền `map.keySet()` thì method mới nhận."
    - "Không có ép kiểu nào ở đây: compiler thấy `HashMap` không phải `Collection` và chặn ngay lúc biên dịch."
---

## Trả lời ngắn

**Collections Framework** là bộ **interface và class trong `java.util`** để chứa nhóm object: **`List`**, **`Set`**, **`Queue`**, **`Map`**. Chọn theo **thao tác dùng nhiều nhất**.

```mermaid
flowchart TD
  N["Thao tác gọi nhiều nhất?"] -->|"duyệt, theo index"| L["ArrayList"]
  N -->|"đã có chưa?"| S["HashSet"]
  N -->|"tra theo key, đếm"| M["HashMap"]
  N -->|"hàng đợi, stack"| D["ArrayDeque"]
  N -->|"nhỏ nhất trước"| P["PriorityQueue"]
```

**3 ý phải nói:**

1. Viết code theo interface, ví dụ `List`.
2. `Map` không phải `Collection`.
3. Chọn theo thao tác, không theo thói quen.

## 1. Bốn interface khác nhau thế nào?

Giống bốn kiểu cất đồ: hàng người xếp số (`List`), danh sách khách mời không trùng tên (`Set`), quầy lấy số chờ (`Queue`), danh bạ tên → số điện thoại (`Map`).

| Interface | Đặc điểm | Hay dùng |
|---|---|---|
| `List` | có thứ tự, có index, cho trùng | `ArrayList` |
| `Set` | không trùng | `HashSet` |
| `Queue`/`Deque` | lấy theo thứ tự xử lý | `ArrayDeque` |
| `Map` | key → value | `HashMap` |

## 2. Vì sao viết theo interface?

```java
List<String> names = new ArrayList<>();   // sau này đổi sang loại khác chỉ sửa một chỗ
void process(Collection<?> c) { }
process(new HashMap<>());                 // lỗi biên dịch: Map không phải Collection
process(map.keySet());                    // đúng
```

## 3. Chọn thế nào khi đi làm?

- Cần index, duyệt theo thứ tự: `ArrayList`.
- Kiểm tra "đã có chưa": `HashSet`.
- Tra cứu theo khoá: `HashMap`.
- Hàng đợi, stack: `ArrayDeque`.

## Câu hỏi nối tiếp

- **Vì sao cần nó thay vì mảng?** Tự giãn, có sẵn method tìm, xoá, sắp xếp.
- **List không cho sửa?** `List.of(...)` hoặc `List.copyOf(...)`.
- **Bẫy:** "`Map` kế thừa `Collection`." `Map` là nhánh riêng; muốn duyệt thì dùng `keySet()`, `values()` hoặc `entrySet()`.
