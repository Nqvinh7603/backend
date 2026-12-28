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

Collections Framework là bộ interface và class trong `java.util` để chứa nhóm object, chia thành `List`, `Set`, `Queue` và `Map`. Chọn loại nào thì nhìn vào thao tác code gọi nhiều nhất.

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

## 1. Khi nào dùng `List`, `Set`, `Map`, `Queue`

Đọc file 500 email đăng ký vào `List` thì giữ nguyên thứ tự dòng, lấy được dòng thứ 10 và giữ cả email trùng. Đổ sang `Set` thì mỗi email chỉ còn một.

Muốn biết mỗi tên miền có bao nhiêu người thì cần `Map`, key là tên miền, value là số đếm. Tới lúc gửi thư chào, bỏ email vào `Queue` rồi lấy ra từng cái, cái vào trước gửi trước.

Class hay dùng cho bốn loại lần lượt là `ArrayList`, `HashSet`, `HashMap` và `ArrayDeque`.

## 2. `Map` không kế thừa `Collection`

`List`, `Set`, `Queue` đều kế thừa `Collection`. `Map` chứa cặp key và value nên đứng riêng một nhánh, compiler chặn ngay khi bạn đưa nó vào chỗ cần `Collection`:

```java
List<String> names = new ArrayList<>();   // sau này đổi sang loại khác chỉ sửa một chỗ
void process(Collection<?> c) { }
process(new HashMap<>());                 // lỗi biên dịch: Map không phải Collection
process(map.keySet());                    // đúng
```

Dòng đầu khai báo biến kiểu `List` thay vì `ArrayList`. Phần code còn lại chỉ biết `List`, đổi class phía sau không phải sửa theo.

## 3. Đổi `List` sang `HashSet` khi gọi `contains` nhiều

Lọc email đã gửi bằng `sentList.contains(email)` thì mỗi lần hỏi phải dò cả list. 500 email mới dò trong 10.000 email cũ có thể tới 5 triệu phép so sánh. Đổi `sentList` thành `HashSet`, mỗi lần hỏi trung bình O(1), tức khoảng 500 lần tra.

Chỉ duyệt hoặc lấy theo index thì `ArrayList` vẫn hợp nhất. Lúc nào cũng cần phần tử nhỏ nhất trước thì dùng `PriorityQueue`.

## Câu hỏi nối tiếp

- **Vì sao cần nó thay vì mảng?** Tự giãn, có sẵn method tìm, xoá, sắp xếp.
- **List không cho sửa?** `List.of(...)` hoặc `List.copyOf(...)`.
- **Bẫy:** Vẽ `Map` nằm dưới `Collection` là sai cây kế thừa. Muốn duyệt `Map` thì dùng `keySet()`, `values()` hoặc `entrySet()`.
