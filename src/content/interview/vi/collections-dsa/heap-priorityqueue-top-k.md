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

`PriorityQueue` là **min-heap**: phần tử nhỏ nhất luôn ở đỉnh, `offer`/`poll` **O(log n)**. **Top K lớn nhất**: giữ **min-heap K phần tử**, gặp số lớn hơn đỉnh thì thay.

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

## 1. Top 100 trong 1 tỷ số viết thế nào?

Giống giữ 100 ghế VIP: ai yếu nhất trong ghế VIP ngồi ở cửa; người mới mạnh hơn thì người ở cửa phải ra.

```java
PriorityQueue<Integer> heap = new PriorityQueue<>();   // min-heap
for (int x : stream) {
    heap.offer(x);
    if (heap.size() > 100) heap.poll();   // bỏ số nhỏ nhất
}
```

## 2. Gộp K danh sách đã sắp thế nào?

Heap chứa phần tử đầu của mỗi danh sách; lấy nhỏ nhất ra rồi nạp phần tử kế tiếp của danh sách đó. Tổng O(N log K).

## 3. `PriorityQueue` có bẫy gì?

- Duyệt bằng for-each **không theo thứ tự ưu tiên**; phải `poll` dần mới ra đúng thứ tự.
- Không an toàn đa luồng; đa luồng dùng `PriorityBlockingQueue`.
- Sửa field dùng để so sánh sau khi đã cho vào heap thì heap sai.

## Câu hỏi nối tiếp

- **Median của luồng số?** Max-heap giữ nửa nhỏ, min-heap giữ nửa lớn, cân bằng hai bên.
- **Vì sao không sort hết rồi lấy 100?** Tốn O(n log n) và phải chứa hết dữ liệu.
- **Bẫy:** "Top K lớn nhất thì dùng max-heap chứa hết." Tốn O(n) bộ nhớ; min-heap K phần tử chỉ tốn O(K).
