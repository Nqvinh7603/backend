---
title: "Lưu đồ thị thế nào, và vì sao BFS tìm được đường ngắn nhất còn DFS thì không?"
level: mid
access: free
order: 560
subtopic: algorithms
tags: [graph, bfs, dijkstra]
posts: [do-thi-va-quy-hoach-dong]
related: [tree-traversal-dfs-bfs-bst, graph-cycle-detection-topological-sort, heap-priorityqueue-top-k]
quiz:
  question: "Tìm đường ít bước nhất giữa hai user trong mạng bạn bè (cạnh không trọng số). Chọn thuật toán nào?"
  options:
    - "DFS, vì nó đi sâu nên tới đích nhanh hơn"
    - "Dijkstra là bắt buộc, vì BFS không xử lý được chu trình"
    - "Bellman-Ford, vì đồ thị bạn bè có chu trình"
    - "BFS, vì nó duyệt theo từng lớp khoảng cách"
  answer: 3
  why: "BFS mở rộng theo lớp nên lần đầu chạm tới đỉnh là qua ít cạnh nhất. DFS đi theo nhánh bất kỳ nên đường đầu tiên tìm thấy không chắc ngắn nhất; BFS có tập đã thăm nên chu trình không phải vấn đề."
---

## Trả lời ngắn

Đồ thị thưa lưu bằng **danh sách kề** (O(V + E)), dày thì **ma trận kề** (O(V²)). **BFS mở rộng theo từng lớp khoảng cách** nên lần đầu chạm tới đỉnh là đường ngắn nhất; **DFS đi sâu theo nhánh bất kỳ** nên không bảo đảm.

```mermaid
flowchart TD
  G["Tìm đường ngắn nhất"] --> W{"Cạnh có trọng số?"}
  W -->|"Không"| B["BFS theo lớp<br/>O(V + E)"]
  W -->|"Có, không âm"| D["Dijkstra + PriorityQueue<br/>O((V + E) log V)"]
  W -->|"Có số âm"| F["Bellman-Ford"]
```

**3 ý phải nói:**

1. Đồ thị thưa (đa số thực tế): **danh sách kề**; dày hoặc cần kiểm tra cạnh O(1): **ma trận kề**.
2. Không trọng số: **BFS** cho đường ngắn nhất vì duyệt **theo lớp**; **DFS** không bảo đảm.
3. Trọng số không âm: **Dijkstra**, O((V + E) log V); trọng số âm: **Bellman-Ford**.

## 1. Danh sách kề hay ma trận kề?

| Tiêu chí | Danh sách kề | Ma trận kề |
|---|---|---|
| Bộ nhớ | O(V + E) | O(V²) |
| Kiểm tra cạnh u–v | O(bậc u) | O(1) |
| Duyệt hàng xóm | O(bậc u) | O(V) |

1 triệu user, mỗi người 200 bạn: danh sách kề ~200 triệu mục; ma trận cần 10¹² ô, không khả thi.

## 2. Vì sao BFS tìm được đường ngắn nhất?

- BFS duyệt hết các đỉnh cách nguồn 1 bước, rồi 2 bước, rồi 3 bước...
- Đỉnh được chạm lần đầu ở lớp k thì không có đường nào ngắn hơn k.
- DFS có thể đi vòng rất xa trước khi chạm đỉnh; muốn chắc ngắn nhất phải liệt kê mọi đường.

Đánh dấu `visited` khi **đưa vào** queue, không phải khi lấy ra, để tránh thêm trùng.

## 3. Dijkstra với `PriorityQueue` viết thế nào?

```java
dist[src] = 0; pq.offer(new long[]{0, src});
while (!pq.isEmpty()) {
    long[] cur = pq.poll();
    int u = (int) cur[1];
    if (cur[0] > dist[u]) continue;      // bỏ entry cũ (stale)
    for (Edge e : adj.get(u)) {
        long nd = dist[u] + e.w();
        if (nd < dist[e.to()]) { dist[e.to()] = nd; pq.offer(new long[]{nd, e.to()}); }
    }
}
```

- `PriorityQueue` của Java **không có decrease-key**, nên tìm được đường tốt hơn thì thêm entry mới.
- Dòng `continue` bỏ entry cũ để không xử lý lại đỉnh đã chốt.
- Độ phức tạp **O((V + E) log V)**. Trọng số âm thì Dijkstra sai, cần **Bellman-Ford**.

## 4. Backend dùng ở đâu?

- **Gợi ý kết bạn bậc 2**: BFS giới hạn độ sâu.
- **Định tuyến giao hàng**: Dijkstra/A*.
- **Phân tích phụ thuộc** giữa các service.

## Câu hỏi nối tiếp

- **Trọng số chỉ 0 hoặc 1?** 0-1 BFS với deque: cạnh 0 đẩy đầu, cạnh 1 đẩy cuối, O(V + E).
- **BFS tốn bộ nhớ bao nhiêu?** O(V) cho queue và `visited`; với đồ thị mạng xã hội nên giới hạn độ sâu.
- **Bẫy:** "DFS cũng tìm đường ngắn nhất nếu duyệt hết." Phải liệt kê mọi đường, chi phí bùng nổ theo cấp số mũ.
