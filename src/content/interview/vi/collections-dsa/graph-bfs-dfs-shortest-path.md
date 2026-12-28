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

BFS duyệt theo từng lớp khoảng cách, nên lần đầu chạm tới một đỉnh là qua ít cạnh nhất. DFS đi hết một nhánh trước nên không bảo đảm điều đó.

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

## 1. BFS xét hết đỉnh cách 1 bước rồi mới tới 2 bước

An là bạn của Bình và Chi, Bình cũng là bạn của Chi. Tìm đường từ An tới Chi, DFS có thể rẽ sang Bình trước và trả về An → Bình → Chi, dài hai bước. BFS xét mọi bạn trực tiếp của An trước nên gặp Chi ngay.

```java
Queue<Integer> q = new ArrayDeque<>(List.of(start));
dist.put(start, 0);
while (!q.isEmpty()) { int u = q.poll();
    for (int v : adj.get(u)) if (dist.putIfAbsent(v, dist.get(u) + 1) == null) q.add(v); }
```

`dist` vừa giữ khoảng cách vừa đánh dấu đỉnh đã thăm.

## 2. Mạng bạn bè nên lưu bằng danh sách kề

Danh sách kề giữ cho mỗi đỉnh một list các đỉnh nối với nó, tốn O(V + E). Ma trận kề là bảng V × V, tốn O(V²): một triệu user cần 10¹² ô, dù mỗi người chỉ có vài trăm bạn. Ma trận chỉ đáng dùng khi đồ thị nhỏ, dày và phải hỏi liên tục "hai đỉnh này có nối nhau không", vì mỗi lần tra chỉ O(1).

## 3. Cạnh có trọng số thì chuyển sang Dijkstra

Đường thẳng từ A tới C dài 10 km, còn đi qua B dài 3 + 4 = 7 km. BFS chỉ đếm số cạnh nên chọn đường 10 km. Dijkstra thay hàng đợi bằng `PriorityQueue` theo tổng khoảng cách, luôn lấy đỉnh gần nhất ra trước. Nó chỉ đúng khi trọng số không âm; có cạnh âm thì dùng Bellman-Ford.

## Câu hỏi nối tiếp

- **Backend dùng ở đâu?** Gợi ý "bạn của bạn", routing, phụ thuộc giữa service.
- **Đồ thị có chu trình thì BFS có lặp mãi không?** Không, tập đã thăm chặn việc đi lại.
- **Bẫy:** Dừng DFS ngay ở đường đầu tiên tìm thấy thì dễ trả về đường vòng. Muốn chắc ngắn nhất, DFS phải thử hết mọi đường.
