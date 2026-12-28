---
title: "Heap và PriorityQueue dùng thế nào cho bài top K, gộp K danh sách và median của luồng số?"
level: mid
access: pro
order: 550
subtopic: algorithms
tier: extended
tags: [heap, priority-queue, top-k]
posts: [cay-va-heap-cho-phong-van, thuat-toan-co-ban-phan-2]
related: [hash-linked-tree-set-map-choice, graph-bfs-dfs-shortest-path, external-sort-large-file]
quiz:
  question: "Lấy 100 số lớn nhất từ một luồng 1 tỷ số, bộ nhớ có hạn. Cách nào đúng?"
  options:
    - "Sort cả luồng rồi lấy 100 phần tử cuối"
    - "Max-heap chứa hết 1 tỷ số rồi `poll` 100 lần"
    - "`HashSet` 100 phần tử, tìm số nhỏ nhất trong O(1)"
    - "Min-heap cỡ 100, số mới lớn hơn đỉnh thì thay đỉnh"
  answer: 3
  why: "Min-heap K phần tử giữ K số lớn nhất đã thấy, tốn O(n log K) thời gian và O(K) bộ nhớ. Max-heap chứa hết dữ liệu tốn O(n) bộ nhớ, còn `HashSet` không có thứ tự nên không tìm nhanh được số nhỏ nhất để thay."
  wrong:
    - "Sort cần giữ cả 1 tỷ số trong bộ nhớ và tốn O(n log n), trong khi chỉ cần 100 số."
    - "Heap chứa cả 1 tỷ số tốn O(n) bộ nhớ, đúng thứ đề bài không có."
    - "`HashSet` không có thứ tự, nên tìm số nhỏ nhất phải duyệt cả 100 phần tử mỗi lần, không phải O(1)."
---

## Trả lời ngắn

`PriorityQueue` là min-heap: phần tử nhỏ nhất ở đỉnh, `offer` và `poll` tốn O(log n). Lấy K số lớn nhất thì giữ min-heap K phần tử, gặp số lớn hơn đỉnh thì thay.

```mermaid
flowchart TD
  S["Phần tử mới x"] --> F{"Heap chưa đủ K?"}
  F -->|"Đúng"| A["offer(x)"]
  F -->|"Đủ rồi"| C{"x lớn hơn đỉnh?"}
  C -->|"Có"| R["poll() rồi offer(x)"]
  C -->|"Không"| D["Bỏ qua x"]
```

**3 ý phải nói:**

1. Top K tốn O(n log K), bộ nhớ O(K).
2. Max-heap: truyền `Comparator.reverseOrder()`.
3. Median luồng số dùng hai heap.

## 1. Top 100 của 1 tỷ số chỉ cần heap 100 phần tử

1 tỷ số `int` chiếm khoảng 4 GB. Đề chỉ hỏi 100 số lớn nhất nên không cần giữ hết. Đỉnh của min-heap là số nhỏ nhất trong 100 số đang giữ, cũng là số duy nhất phải so với số mới tới.

```java
PriorityQueue<Integer> heap = new PriorityQueue<>();   // min-heap
for (int x : stream) {
    heap.offer(x);
    if (heap.size() > 100) heap.poll();   // bỏ số nhỏ nhất
}
```

Code thêm trước rồi bỏ số nhỏ nhất, kết quả giống hình. Xét đỉnh trước thì đỡ tốn công hơn.

## 2. Gộp K danh sách đã sắp: heap giữ K phần tử đầu

Số nhỏ nhất luôn đứng đầu một danh sách nào đó. Cho K phần tử đầu vào heap, `poll` số nhỏ nhất ra, rồi nạp phần tử kế tiếp của đúng danh sách ấy. Heap không bao giờ quá K phần tử, nên gộp N phần tử tốn O(N log K).

## 3. Duyệt `PriorityQueue` bằng for-each không ra thứ tự đã sắp

Thêm lần lượt 3, 2, 1 rồi in heap ra sẽ thấy `[1, 3, 2]`. Mảng bên trong chỉ bảo đảm cha nhỏ hơn hoặc bằng con; muốn đúng thứ tự phải `poll` từng phần tử.

Đừng sửa field dùng để so sánh khi object đang trong heap, vì heap không tự xếp lại. Nhiều thread thì dùng `PriorityBlockingQueue`.

## Câu hỏi nối tiếp

- **Median của luồng số?** Max-heap giữ nửa nhỏ, min-heap giữ nửa lớn, kích thước lệch nhau tối đa 1; median nằm ở đỉnh.
- **Vì sao không sort hết rồi lấy 100?** Tốn O(n log n) và phải chứa hết dữ liệu.
- **Bẫy:** Nghe "lớn nhất" rồi chọn max-heap chứa hết dữ liệu thì tốn O(n) bộ nhớ, luồng 1 tỷ số dễ gây `OutOfMemoryError`.
