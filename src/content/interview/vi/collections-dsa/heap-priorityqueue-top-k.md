---
title: "Heap và PriorityQueue dùng thế nào cho bài top K, gộp K danh sách và median của luồng số?"
level: mid
access: pro
order: 360
subtopic: algorithms
tags: [heap, priority-queue, top-k]
posts: [cay-va-heap-cho-phong-van, thuat-toan-co-ban-phan-2]
related: [hash-linked-tree-set-map-choice, graph-bfs-dfs-shortest-path, external-sort-large-file]
---

## Trả lời ngắn

`PriorityQueue` của Java là **min-heap** nhị phân trên mảng: `peek` O(1), `offer`/`poll` O(log n); max-heap thì truyền `Comparator.reverseOrder()`. **Top K lớn nhất**: giữ **min-heap kích thước K**, phần tử mới lớn hơn đỉnh thì thay đỉnh. Tốn **O(n log K) thời gian, O(K) bộ nhớ**, chạy được trên luồng dữ liệu; sort toàn bộ tốn O(n log n) và O(n) bộ nhớ.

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

## Tóm tắt

- `PriorityQueue` = min-heap; `offer`/`poll` O(log n).
- Top K lớn nhất: min-heap kích thước K, O(n log K).
- Gộp K list: heap K phần tử, O(N log K).
- Median luồng: hai heap; dữ liệu khổng lồ dùng sketch.

## Câu hỏi nối tiếp

- **Quickselect thì sao?** Tìm phần tử thứ K trung bình O(n), nhưng cần cả dữ liệu trong RAM và sửa mảng.
- **Top K trên hệ phân tán?** Mỗi node tính cục bộ rồi gộp; nhưng top K toàn cục cần đếm chính xác theo khoá trước, không gộp top K từng node một cách máy móc.
- **Bẫy:** "Top K lớn nhất thì dùng max-heap." Max-heap phải chứa hết n phần tử; min-heap kích thước K mới tiết kiệm.
