---
title: "Lưu đồ thị thế nào, và vì sao BFS tìm được đường ngắn nhất còn DFS thì không?"
level: mid
access: pro
order: 560
subtopic: algorithms
tier: extended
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
  wrong:
    - "DFS đi theo một nhánh bất kỳ, nên đường đầu tiên nó tìm thấy có thể dài hơn nhiều so với đường ngắn nhất."
    - "BFS xử lý chu trình bằng tập đã thăm. Dijkstra chỉ cần khi cạnh có trọng số; ở đây nó cho cùng kết quả mà tốn thêm heap."
    - "Bellman-Ford dành cho cạnh có trọng số âm và chậm hơn nhiều. Chu trình thì BFS xử lý được bằng tập đã thăm."
---

## Trả lời ngắn

**BFS đi theo từng lớp**, nên lần đầu chạm tới đỉnh là **đường ít bước nhất**. **DFS đi sâu** nên không bảo đảm.

```mermaid
flowchart TD
  G["Tìm đường ngắn nhất"] --> W{"Cạnh có trọng số?"}
  W -->|"Không"| B["BFS theo lớp<br/>O(V + E)"]
  W -->|"Có, không âm"| D["Dijkstra + PriorityQueue<br/>O((V + E) log V)"]
  W -->|"Có số âm"| F["Bellman-Ford"]
```

**3 ý phải nói:**

1. Đồ thị thưa: lưu danh sách kề.
2. Có trọng số dương: Dijkstra.
3. DFS hợp tìm chu trình.

## 1. Vì sao BFS tìm được đường ngắn nhất?

Giống ném hòn sỏi xuống hồ: sóng lan đều từng vòng, vòng nào chạm tới đỉnh trước thì đó là khoảng cách ngắn nhất.

```java
Queue<Integer> q = new ArrayDeque<>(List.of(start));
dist.put(start, 0);
while (!q.isEmpty()) { int u = q.poll();
    for (int v : adj.get(u)) if (dist.putIfAbsent(v, dist.get(u) + 1) == null) q.add(v); }
```

## 2. Danh sách kề hay ma trận kề?

| Cách lưu | Bộ nhớ | Hợp khi |
|---|---|---|
| Danh sách kề | O(V + E) | đồ thị thưa (mạng bạn bè) |
| Ma trận kề | O(V²) | đồ thị dày, cần hỏi nhanh "có cạnh không" |

## 3. Dijkstra khác BFS ở đâu?

Thay hàng đợi thường bằng `PriorityQueue` theo khoảng cách, luôn lấy đỉnh gần nhất ra trước. Chỉ đúng khi trọng số không âm.

## Câu hỏi nối tiếp

- **Backend dùng ở đâu?** Gợi ý "bạn của bạn", routing, phụ thuộc giữa service.
- **Đồ thị có chu trình thì BFS có lặp mãi không?** Không, tập đã thăm chặn việc đi lại.
- **Bẫy:** "DFS tới đích nhanh hơn nên ngắn hơn." Đường DFS tìm thấy đầu tiên không chắc ngắn nhất.
