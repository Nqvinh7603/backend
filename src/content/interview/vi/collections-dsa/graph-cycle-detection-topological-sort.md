---
title: "Phát hiện chu trình trong đồ thị có hướng thế nào, và topological sort xuất hiện ở đâu trong backend?"
level: mid
access: pro_only
order: 570
subtopic: algorithms
tier: extended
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
  wrong:
    - "Kahn đưa mọi đỉnh in-degree 0 vào hàng đợi ngay từ đầu, nên đồ thị nhiều thành phần rời vẫn được xử lý hết."
    - "Các đỉnh còn lại đều đang chờ nhau, không có đỉnh nào chạy trước được, nên không có thứ tự hợp lệ."
    - "Kahn chạy trên mọi đồ thị có hướng không chu trình (DAG), không riêng gì cây."
---

## Trả lời ngắn

**Thuật toán Kahn**: lấy dần đỉnh **không còn phải chờ ai** (in-degree 0); còn sót đỉnh là **có chu trình**. Cả hai cách đều O(V + E).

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

1. Thứ tự topo: việc sau việc nó cần.
2. Kahn còn sót đỉnh là có vòng.
3. Hoặc dùng DFS ba màu.

## 1. Thuật toán Kahn chạy thế nào?

Giống mặc đồ: phải mặc tất trước giày. Ai không cần gì trước thì làm trước, làm xong thì gạch khỏi danh sách chờ của người khác.

```java
Queue<String> ready = new ArrayDeque<>(nodesWithInDegree0);
while (!ready.isEmpty()) { String u = ready.poll(); order.add(u);
    for (String v : next.get(u)) if (inDeg.merge(v, -1, Integer::sum) == 0) ready.add(v); }
boolean hasCycle = order.size() < nodeCount;
```

## 2. Vì sao DFS cần ba màu?

- **Trắng**: chưa thăm.
- **Xám**: đang trên stack đệ quy; gặp cạnh tới đỉnh xám là có vòng.
- **Đen**: đã xong; gặp đỉnh đen thì bình thường, không phải vòng.

## 3. Backend gặp ở đâu?

- Thứ tự chạy migration, build module (Maven, Gradle).
- Khởi tạo bean phụ thuộc nhau; vòng thì báo lỗi phụ thuộc vòng.
- Pipeline job: bước nào chạy sau bước nào.

## Câu hỏi nối tiếp

- **Đồ thị không liên thông thì sao?** Kahn vẫn chạy, vì bắt đầu từ mọi đỉnh in-degree 0.
- **Thứ tự topo có duy nhất không?** Không, nhiều thứ tự cùng hợp lệ.
- **Bẫy:** "Hai màu là đủ để tìm chu trình." Đồ thị có hướng cần phân biệt đỉnh đang thăm với đỉnh đã xong.
