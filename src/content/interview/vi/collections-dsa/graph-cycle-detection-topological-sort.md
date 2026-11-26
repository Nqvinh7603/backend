---
title: "Phát hiện chu trình trong đồ thị có hướng thế nào, và topological sort xuất hiện ở đâu trong backend?"
level: mid
access: free
order: 200
tags: [graph, topological-sort, dfs]
posts: [do-thi-va-quy-hoach-dong]
related: [graph-bfs-dfs-shortest-path, tree-traversal-dfs-bfs-bst]
---

## Trả lời ngắn

Dùng DFS với ba trạng thái (chưa thăm / đang trên stack / đã xong): gặp cạnh trỏ tới đỉnh đang trên stack là có chu trình. Hoặc dùng thuật toán Kahn: liên tục lấy các đỉnh có in-degree 0; nếu cuối cùng còn đỉnh chưa lấy được thì đồ thị có chu trình. Cả hai O(V + E) và đồng thời cho ra thứ tự topo — thứ tự thực thi sao cho mọi phụ thuộc chạy trước.

## Giải thích sâu

### Kahn's algorithm

```java
Map<String, Integer> indeg = ...;            // số phụ thuộc chưa xong
Deque<String> ready = new ArrayDeque<>();
indeg.forEach((v, d) -> { if (d == 0) ready.add(v); });
List<String> order = new ArrayList<>();
while (!ready.isEmpty()) {
    String v = ready.poll();
    order.add(v);
    for (String w : adj.getOrDefault(v, List.of()))
        if (indeg.merge(w, -1, Integer::sum) == 0) ready.add(w);
}
if (order.size() < indeg.size()) throw new IllegalStateException("cycle");
```

Kahn tự nhiên cho biết **những gì chạy song song được**: mọi đỉnh cùng nằm trong `ready` một lúc không phụ thuộc nhau.

### Vì sao DFS cần ba màu

Với đồ thị có hướng, gặp lại một đỉnh "đã xong" không phải chu trình (chỉ là hai đường cùng tới một đỉnh). Chỉ cạnh quay về đỉnh **đang xử lý** (back edge) mới là chu trình. Hai màu chỉ đủ cho đồ thị vô hướng.

### Trong hệ thống backend

- Build tool: Maven/Gradle sắp xếp module, Gradle task graph.
- Spring khởi tạo bean theo phụ thuộc và báo lỗi circular dependency.
- Migration DB, workflow/DAG engine (Airflow, Temporal), CI pipeline.
- Thứ tự xoá/insert bảng theo foreign key khi seed hoặc xoá dữ liệu.
- Phát hiện deadlock: chu trình trong wait-for graph giữa các transaction.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: báo chu trình cụ thể cho người dùng? DFS lưu đường đi hiện tại, khi gặp back edge thì cắt đoạn từ đỉnh đó tới cuối.
- Thứ tự topo không duy nhất; cần ổn định (cho build tái lập) thì dùng `PriorityQueue` thay cho queue.
- **Hiểu lầm thường gặp:** DFS gặp đỉnh đã thăm là có chu trình. Chỉ đúng với đồ thị vô hướng (trừ cạnh về cha); đồ thị có hướng cần phân biệt "đang trên stack".
