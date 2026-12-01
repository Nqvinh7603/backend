---
title: "Phát hiện chu trình trong đồ thị có hướng thế nào, và topological sort xuất hiện ở đâu trong backend?"
level: mid
access: free
order: 570
subtopic: algorithms
tags: [graph, topological-sort, dfs]
posts: [do-thi-va-quy-hoach-dong]
related: [graph-bfs-dfs-shortest-path, tree-traversal-dfs-bfs-bst]
quiz:
  question: "Chạy thuật toán Kahn trên đồ thị phụ thuộc giữa các migration. Hết đỉnh in-degree 0 mà vẫn còn đỉnh chưa lấy. Điều đó nghĩa là gì?"
  options:
    - "Đồ thị có chu trình: các đỉnh còn lại phụ thuộc vòng"
    - "Đồ thị không liên thông, phải chạy lại từ đỉnh khác"
    - "Thứ tự topo đã xong, các đỉnh còn lại chạy cuối cùng"
    - "Thuật toán sai, vì Kahn chỉ chạy được trên cây"
  answer: 0
  why: "Đỉnh nằm trong chu trình luôn còn cạnh vào từ nhau nên in-degree không bao giờ về 0. Đồ thị không liên thông vẫn chạy bình thường, vì Kahn bắt đầu từ mọi đỉnh in-degree 0."
---

## Trả lời ngắn

Dùng **DFS ba trạng thái**: gặp cạnh trỏ tới đỉnh **đang trên stack** là có chu trình; hoặc **thuật toán Kahn**: lấy dần đỉnh **in-degree 0**, còn sót đỉnh là có chu trình. Cả hai O(V + E) và cho ra **thứ tự topo**.

```mermaid
flowchart TD
  A["Tính in-degree<br/>mọi đỉnh"] --> Q["Queue các đỉnh<br/>in-degree 0"]
  Q --> P["Lấy đỉnh ra thứ tự<br/>giảm in-degree hàng xóm"]
  P -->|"hàng xóm về 0"| Q
  P --> C{"Lấy đủ V đỉnh?"}
  C -->|"Có"| T["Thứ tự topo"]
  C -->|"Không"| X["Có chu trình"]
```

**3 ý phải nói:**

1. **DFS ba màu** (chưa thăm / đang trên stack / xong): **back edge** tới đỉnh đang trên stack là chu trình.
2. **Kahn**: lấy dần đỉnh **in-degree 0**; còn sót đỉnh là có chu trình; cả hai **O(V + E)** và cho **thứ tự topo**.
3. Kahn cho thấy các bước **chạy song song** được: các đỉnh cùng lúc có in-degree 0 không phụ thuộc nhau.

## 1. Thuật toán Kahn viết thế nào?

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

Kahn còn cho biết **cái gì chạy song song được**: các đỉnh cùng nằm trong `ready` một lúc không phụ thuộc nhau.

## 2. Vì sao DFS cần ba màu?

- **Đồ thị có hướng**: gặp lại đỉnh "đã xong" **không phải** chu trình, chỉ là hai đường cùng tới một đỉnh.
- Chỉ **back edge** (cạnh quay về đỉnh đang xử lý) mới là chu trình.
- **Hai màu** chỉ đủ cho đồ thị vô hướng.

## 3. Backend gặp topological sort ở đâu?

- **Build tool**: Maven/Gradle sắp module, Gradle task graph.
- **Spring**: khởi tạo bean theo phụ thuộc, báo lỗi circular dependency.
- **Migration DB, workflow/DAG engine** (Airflow, Temporal), CI pipeline.
- **Foreign key**: thứ tự insert/xoá bảng khi seed hoặc xoá dữ liệu.
- **Phát hiện deadlock**: chu trình trong wait-for graph giữa các transaction.

## Câu hỏi nối tiếp

- **Báo chu trình cụ thể cho người dùng thế nào?** DFS lưu đường đi hiện tại; gặp back edge thì cắt đoạn từ đỉnh đó tới cuối.
- **Thứ tự topo có duy nhất không?** Không; cần ổn định (build tái lập) thì dùng `PriorityQueue` thay queue.
- **Bẫy:** "DFS gặp đỉnh đã thăm là có chu trình." Chỉ đúng với đồ thị vô hướng (trừ cạnh về cha); đồ thị có hướng phải phân biệt "đang trên stack".
