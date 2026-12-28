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

Thuật toán Kahn lấy dần các đỉnh có in-degree 0, tức không còn phải chờ đỉnh nào. Lấy hết mà vẫn sót đỉnh là có chu trình.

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

## 1. Kahn xếp thứ tự build cho ba module

Module `web` cần `service`, còn `service` cần `repo`. In-degree là số module phải build trước, nên `repo` bằng 0 và được lấy ra đầu tiên. Lấy xong `repo` thì `service` giảm về 0, rồi tới `web`.

```java
Queue<String> ready = new ArrayDeque<>(nodesWithInDegree0);
while (!ready.isEmpty()) { String u = ready.poll(); order.add(u);
    for (String v : next.get(u)) if (inDeg.merge(v, -1, Integer::sum) == 0) ready.add(v); }
boolean hasCycle = order.size() < nodeCount;
```

Giờ thêm một phụ thuộc từ `repo` sang `web`. Cả ba đều có in-degree 1, hàng đợi rỗng từ đầu, `order` không có module nào: đó là chu trình. Mỗi đỉnh và mỗi cạnh chỉ xét một lần nên tốn O(V + E).

## 2. DFS ba màu tách đỉnh đang thăm khỏi đỉnh đã xong

DFS cũng tìm được chu trình trong O(V + E). Đỉnh trắng là chưa thăm, xám là đang nằm trên stack đệ quy, đen là đã duyệt xong. Gặp đỉnh xám nghĩa là đã quay lại chính đường đang đi, tức có vòng. Gặp đỉnh đen thì bình thường.

## 3. Maven, Spring và pipeline đều cần thứ tự topo

Maven và Gradle xếp thứ tự module theo cách này, gặp vòng thì dừng build. Spring phải tạo bean được phụ thuộc trước; hai bean cần nhau qua constructor thì ứng dụng không khởi động được và báo circular reference. Các pipeline job như Airflow cũng yêu cầu đồ thị không có vòng. Flyway thì không cần, vì nó chạy migration theo số version.

## Câu hỏi nối tiếp

- **Đồ thị không liên thông thì sao?** Kahn vẫn chạy, vì bắt đầu từ mọi đỉnh in-degree 0.
- **Thứ tự topo có duy nhất không?** Không, nhiều thứ tự cùng hợp lệ.
- **Bẫy:** DFS chỉ đánh dấu "đã thăm" sẽ báo nhầm chu trình khi A trỏ tới B và C, rồi cả hai cùng trỏ tới D.
