---
title: "Heap và PriorityQueue dùng thế nào cho bài top K, gộp K danh sách và median của luồng số?"
level: mid
access: pro
order: 550
subtopic: algorithms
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
---

## Trả lời ngắn

`PriorityQueue` là **min-heap** trên mảng: `peek` O(1), `offer`/`poll` O(log n). **Top K lớn nhất**: giữ **min-heap kích thước K**, phần tử mới lớn hơn đỉnh thì thay đỉnh: **O(n log K) thời gian, O(K) bộ nhớ**.

```mermaid
flowchart TD
  S["Phần tử mới x"] --> F{"Heap chưa đủ K?"}
  F -->|"Đúng"| A["offer(x)"]
  F -->|"Đủ rồi"| C{"x lớn hơn đỉnh?"}
  C -->|"Có"| R["poll() rồi offer(x)"]
  C -->|"Không"| D["Bỏ qua x"]
```

**3 ý phải nói:**

1. **`PriorityQueue`** = **min-heap**; `offer`/`poll` **O(log n)**; max-heap thì truyền `Comparator.reverseOrder()`.
2. Top K lớn nhất: **min-heap kích thước K**, **O(n log K)**, chạy được trên luồng; gộp K list: heap K phần tử, **O(N log K)**.
3. **Median luồng số**: **hai heap**; dữ liệu khổng lồ thì dùng **sketch**.

## 1. Top 100 trong 10 triệu viết thế nào?

```java
PriorityQueue<Long> heap = new PriorityQueue<>(101);
for (long x : stream) {
    if (heap.size() < 100) heap.offer(x);
    else if (x > heap.peek()) { heap.poll(); heap.offer(x); }
}
```

- log₂100 ≈ 7 so với log₂10⁷ ≈ 23.
- Chỉ giữ 100 phần tử thay vì 10 triệu.
- **Top sản phẩm bán chạy**: đếm theo `productId` bằng `HashMap` (hoặc `GROUP BY` trong DB) trước, rồi mới dùng heap trên các tổng.

## 2. Gộp K danh sách đã sắp thế nào?

1. Đưa phần tử đầu của mỗi list vào min-heap.
2. `poll` phần tử nhỏ nhất, đưa phần tử kế tiếp của list đó vào.
3. Lặp tới khi heap rỗng.

Tổng **O(N log K)** (N là tổng số phần tử); gộp lần lượt từng list thì O(N·K). Đây là bước merge của external sort và của compaction trong LSM-tree.

## 3. Median của luồng số?

- **Hai heap**: max-heap giữ nửa nhỏ, min-heap giữ nửa lớn, kích thước chênh nhau tối đa 1.
- Thêm O(log n), lấy median O(1).
- **Quá lớn cho RAM**: chấp nhận xấp xỉ bằng sketch (t-digest, HdrHistogram, KLL); giá trị trong khoảng hữu hạn (latency tính bằng ms) thì dùng histogram đếm theo bucket.

## 4. `PriorityQueue` có bẫy gì?

- **Duyệt bằng iterator không theo thứ tự**; chỉ `poll` lần lượt mới có thứ tự.
- **`remove(Object)` là O(n)**.

## Câu hỏi nối tiếp

- **Quickselect thì sao?** Tìm phần tử thứ K trung bình O(n), nhưng cần cả dữ liệu trong RAM và sửa mảng.
- **Top K trên hệ phân tán?** Mỗi node tính cục bộ rồi gộp; nhưng top K toàn cục cần đếm chính xác theo khoá trước, không gộp top K từng node một cách máy móc.
- **Bẫy:** "Top K lớn nhất thì dùng max-heap." Max-heap phải chứa hết n phần tử; min-heap kích thước K mới tiết kiệm.
