---
title: "Lưu đồ thị thế nào, và vì sao BFS tìm được đường ngắn nhất còn DFS thì không?"
level: junior
access: free
order: 120
tags: [graph, bfs, dijkstra]
posts: [do-thi-va-quy-hoach-dong]
related: [tree-traversal-dfs-bfs-bst, graph-cycle-detection-topological-sort, heap-priorityqueue-top-k]
---

## Trả lời ngắn

Đồ thị thưa (đa số đồ thị thực tế) lưu bằng danh sách kề: O(V + E) bộ nhớ; đồ thị dày hoặc cần kiểm tra cạnh O(1) thì dùng ma trận kề O(V²). Trên đồ thị không trọng số, BFS mở rộng theo từng lớp khoảng cách, nên lần đầu chạm tới một đỉnh chính là đường ngắn nhất; DFS đi sâu theo một nhánh bất kỳ nên lần chạm đầu không bảo đảm ngắn nhất. Có trọng số không âm thì dùng Dijkstra.

## Giải thích sâu

### Biểu diễn

| | Danh sách kề | Ma trận kề |
|---|---|---|
| Bộ nhớ | O(V + E) | O(V²) |
| Kiểm tra cạnh u–v | O(bậc u) | O(1) |
| Duyệt hàng xóm | O(bậc u) | O(V) |

1 triệu user, mỗi người 200 bạn: danh sách kề ~200 triệu mục, ma trận cần 10¹² ô — không khả thi.

### Dijkstra với PriorityQueue

```java
dist[src] = 0; pq.offer(new long[]{0, src});
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[1];
    if (cur[0] > dist[u]) continue;      // bỏ entry cũ
    for (Edge e : adj.get(u)) {
        long nd = dist[u] + e.w();
        if (nd < dist[e.to()]) { dist[e.to()] = nd; pq.offer(new long[]{nd, e.to()}); }
    }
}
```

`PriorityQueue` của Java không có thao tác decrease-key, nên khi tìm được đường tốt hơn ta thêm entry mới thay vì cập nhật. Dòng `continue` bỏ qua entry cũ (stale) để không xử lý lại đỉnh đã chốt. Độ phức tạp O((V + E) log V). Trọng số âm thì Dijkstra sai, cần Bellman-Ford.

### Trong backend

Gợi ý kết bạn bậc 2 (BFS giới hạn độ sâu), định tuyến giao hàng (Dijkstra/A*), phân tích phụ thuộc giữa service.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn đánh dấu `visited` khi **đưa vào** queue trong BFS, không phải khi lấy ra, để tránh thêm trùng.
- Hỏi tiếp: đồ thị trọng số 0/1? 0-1 BFS với deque, O(V + E).
- **Hiểu lầm thường gặp:** DFS cũng tìm đường ngắn nhất nếu duyệt hết. Phải liệt kê mọi đường, chi phí bùng nổ theo cấp số mũ.
