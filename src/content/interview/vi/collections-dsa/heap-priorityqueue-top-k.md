---
title: "Heap và PriorityQueue dùng thế nào cho bài top K, gộp K danh sách và median của luồng số?"
level: mid
access: pro
order: 180
tags: [heap, priority-queue, top-k]
posts: [cay-va-heap-cho-phong-van, thuat-toan-co-ban-phan-2]
related: [hash-linked-tree-set-map-choice, graph-bfs-dfs-shortest-path, external-sort-large-file]
---

## Trả lời ngắn

`PriorityQueue` của Java là **min-heap** nhị phân trên mảng: `peek` O(1), `offer`/`poll` O(log n); muốn max-heap thì truyền `Comparator.reverseOrder()`. Top K lớn nhất trong n phần tử: giữ min-heap kích thước K, phần tử mới lớn hơn đỉnh thì thay đỉnh — O(n log K) thời gian, O(K) bộ nhớ, chạy được trên luồng dữ liệu. Sort toàn bộ tốn O(n log n) và O(n) bộ nhớ.

## Giải thích sâu

### Top 100 trong 10 triệu

```java
PriorityQueue<Long> heap = new PriorityQueue<>(101);
for (long x : stream) {
    if (heap.size() < 100) heap.offer(x);
    else if (x > heap.peek()) { heap.poll(); heap.offer(x); }
}
```

log₂100 ≈ 7 so với log₂10⁷ ≈ 23, và chỉ giữ 100 phần tử thay vì 10 triệu. Top sản phẩm bán chạy: trước hết đếm theo `productId` bằng `HashMap` (hoặc `GROUP BY` trong DB), rồi mới dùng heap trên các tổng.

### Gộp K danh sách đã sắp

Đưa phần tử đầu của mỗi list vào min-heap; `poll` phần tử nhỏ nhất, đưa phần tử kế tiếp của list đó vào. Tổng O(N log K) với N là tổng số phần tử. Gộp lần lượt từng list thì O(N·K). Đây chính là bước merge của external sort và của compaction trong LSM-tree.

### Median của luồng số

Hai heap: max-heap giữ nửa nhỏ, min-heap giữ nửa lớn, cân bằng kích thước chênh nhau tối đa 1. Thêm O(log n), lấy median O(1). Nếu dữ liệu quá lớn cho RAM: chấp nhận xấp xỉ bằng sketch (t-digest, HdrHistogram, KLL), hoặc nếu giá trị nằm trong khoảng hữu hạn (latency tính bằng ms) thì dùng histogram đếm theo bucket.

### Bẫy

- Duyệt `PriorityQueue` bằng iterator **không** theo thứ tự; chỉ `poll` lần lượt mới có thứ tự.
- `remove(Object)` là O(n).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: Quickselect tìm phần tử thứ K trung bình O(n), nhưng cần toàn bộ dữ liệu trong RAM và sửa mảng.
- Hệ phân tán: mỗi node tính top K cục bộ rồi gộp; lưu ý top K toàn cục cần đếm chính xác theo khoá trước, không gộp top K của từng node một cách máy móc.
- **Hiểu lầm thường gặp:** muốn top K lớn nhất thì dùng max-heap. Dùng max-heap phải chứa hết n phần tử; min-heap kích thước K mới tiết kiệm.
