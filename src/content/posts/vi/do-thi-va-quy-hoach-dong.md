---
title: "Luyện phỏng vấn: đồ thị và quy hoạch động trong Java"
description: "Đổi tiền tham lam ra 3 đồng trong khi đáp án là 2, và một BFS cho mỗi ô vào hàng đợi hai lần. Từ hai lỗi đó đi qua cách nghĩ một bài quy hoạch động, BFS, Dijkstra, topological sort và union-find lúc phỏng vấn."
date: 2026-11-18
area: dsa
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [graph, bfs, dijkstra, union-find, dynamic-programming, topological-sort]
---

> Cụm bài **Luyện phỏng vấn thuật toán**: [1. Cây và heap](/posts/cay-va-heap-cho-phong-van) · **2. Đồ thị và quy hoạch động**

:::summary
Với quy hoạch động, nói được `dp[...]` nghĩa là gì bằng một câu thì công thức gần như tự ra. Với đồ thị, đọc đề xem các cạnh có giá khác nhau không rồi mới chọn BFS hay Dijkstra. Hai lỗi hay gặp nhất là tin vào cách tham lam mà chưa thử tìm phản ví dụ, và đánh dấu một ô đã thăm quá muộn.
:::

::::sheet
### Danh sách kề và ma trận kề
Hầu hết bài đồ thị dùng **danh sách kề**. Lưới 2D cũng là đồ thị, mỗi ô nối với 4 ô bên cạnh.

| Cách lưu | Bộ nhớ | Dùng khi |
| --- | --- | --- |
| Danh sách kề | O(V + E) | Đồ thị thưa |
| Ma trận kề | O(V²) | Đồ thị dày và V nhỏ |

### BFS, Dijkstra và Bellman-Ford
**BFS** dùng queue và tìm đường có ít cạnh nhất. Khi cạnh có trọng số không âm, dùng **Dijkstra** với `PriorityQueue`.

```mermaid
flowchart TD
  A{"Đường ngắn nhất?"} -->|không trọng số| B["BFS theo tầng, O(V + E)"]
  A -->|trọng số không âm| C["Dijkstra + heap, O(E log V)"]
  A -->|có cạnh âm| D["Bellman-Ford, O(V·E)"]
```

### Topological sort và union-find
Topological sort xếp thứ tự các việc phụ thuộc nhau. Union-find cho biết hai đỉnh đã cùng nhóm chưa khi thêm dần cạnh.

- Kahn lấy đỉnh in-degree 0 rồi giảm in-degree đỉnh kề.
- Union-find nén đường đi và gộp theo hạng nên gần O(1).
- Cạnh nối hai đỉnh cùng nhóm tạo chu trình.

### Quy hoạch động: định nghĩa dp và công thức
Dùng **quy hoạch động** khi đề hỏi số cách, min hoặc max và bài con lặp lại. Nói `dp[...]` nghĩa là gì bằng một câu trước khi viết công thức.

| Bài | `dp` nghĩa là | Công thức |
| --- | --- | --- |
| Leo cầu thang | Số cách tới bậc i | `ways[i-1] + ways[i-2]` |
| Đổi tiền | Số đồng ít nhất cho a | `min(dp[a-c] + 1)` |
| Knapsack 0/1 | Giá trị lớn nhất với sức chứa c | `max(dp[c], dp[c-w] + v)` |

### Knapsack 0/1 duyệt sức chứa từ lớn về nhỏ
Duyệt từ lớn về nhỏ thì `dp[c - w]` vẫn là giá trị trước khi xét món này. Duyệt từ nhỏ lên thì một món bị lấy nhiều lần.

```java
for (int i = 0; i < weight.length; i++)
  for (int c = cap; c >= weight[i]; c--)
    dp[c] = Math.max(dp[c],
        dp[c - weight[i]] + value[i]);
```

### Ghi nhớ
- Nói dấu hiệu trong đề, cách làm và độ phức tạp trước khi code.
- Đệ quy có memo dễ viết, điền bảng thì không lo tràn stack.
- Bài đổi tiền dùng `amount + 1` làm vô cực để không tràn số.
- Knapsack chạy O(n·C), không hợp khi C quá lớn.
### Điểm phỏng vấn
- Khi nào dùng BFS hay Dijkstra? → BFS khi không có trọng số, Dijkstra khi trọng số không âm.
- Phát hiện chu trình có hướng thế nào? → Chạy Kahn, không xếp hết đỉnh là có chu trình.
- Vì sao đổi tiền không dùng tham lam? → Với `{1, 3, 4}` đổi 6, tham lam ra 3 đồng, đáp án là 2.
### Lỗi thường gặp
- Đánh dấu đã thăm khi lấy ô ra khỏi queue thay vì khi cho vào.
- DFS đệ quy trên lưới lớn dễ gây `StackOverflowError`.
- Dùng Dijkstra khi có cạnh âm có thể ra kết quả sai.
::::

Đề bài: có các mệnh giá 1, 3 và 4, đổi 6 đồng sao cho ít đồng xu nhất. Cách ai cũng nghĩ ra đầu tiên là cứ lấy đồng to nhất còn lấy được: 4, rồi 1, rồi 1, thành ba đồng. Đáp án là hai đồng 3.

Cách đó gọi là tham lam (greedy). Nó hay qua được test mẫu, vì đề thường cho mẫu là `{1, 5, 10}`, bộ mà tham lam luôn đúng. Trước khi viết theo kiểu này, hãy bỏ ra hai phút tìm một bộ số làm nó sai.

## Quy hoạch động cho bài đổi tiền: định nghĩa dp[a]

Bỏ tham lam thì phải thử mọi cách. Muốn đổi 6 đồng, đồng cuối cùng là 1, 3 hoặc 4, nên còn lại 5, 3 hoặc 2. Mỗi số đó là một bài y hệt nhưng nhỏ hơn, và các bài nhỏ lặp lại rất nhiều. Giải mỗi bài nhỏ một lần rồi ghi kết quả vào bảng, đó là quy hoạch động (dynamic programming, hay viết tắt là DP).

Lúc phỏng vấn, trước khi viết code hãy nói một câu: `dp[a]` là số đồng ít nhất để đổi ra `a`. Từ câu đó suy ra được công thức. Thử từng đồng `c` làm đồng cuối, lấy `dp[a - c] + 1` nhỏ nhất.

```java
static int coinChange(int[] coins, int amount) {      // {1,3,4}, 6 -> 2
    int[] dp = new int[amount + 1];
    Arrays.fill(dp, amount + 1);                      // "vô cực" mà +1 không tràn
    dp[0] = 0;
    for (int a = 1; a <= amount; a++)
        for (int c : coins)
            if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
    return dp[amount] > amount ? -1 : dp[amount];
}
```

Để ý giá trị "vô cực". Dùng `Integer.MAX_VALUE` thì cộng 1 là tràn thành số âm, và số âm luôn thắng trong `Math.min`. Ở đây `amount + 1` đã đủ lớn, vì không cách đổi nào cần nhiều đồng hơn `amount`.

Các bài DP khác cũng làm theo cách này, chỉ khác câu định nghĩa:

| Bài | `dp` nghĩa là | Công thức |
| --- | --- | --- |
| Dãy tăng dài nhất (LIS) | `dp[i]`: dãy tăng dài nhất kết thúc ở `i` | `max(dp[j] + 1)` với `nums[j] < nums[i]` |
| Dãy con chung (LCS) | `dp[i][j]`: LCS của `a[0..i)` và `b[0..j)` | khớp thì ô chéo + 1, không thì `max` hai ô kề |
| Edit distance | `dp[i][j]`: số phép sửa `a[0..i)` thành `b[0..j)` | khớp thì ô chéo, không thì `1 + min` ba ô |
| Knapsack 0/1 | `dp[c]`: giá trị lớn nhất với sức chứa `c` | `max(dp[c], dp[c - w] + v)`, `c` giảm dần |

Chưa nghĩ ra thứ tự điền bảng thì viết đệ quy có nhớ kết quả (memo) trước, dễ đúng hơn.

## BFS tìm đường ngắn nhất trên lưới

Sang bài thứ hai: tìm đường ngắn nhất từ góc này tới góc kia của một lưới có tường. Lưới là một đồ thị, mỗi ô nối với bốn ô bên cạnh, khỏi cần dựng danh sách kề. Bước nào cũng tốn như nhau nên dùng BFS: thăm hết các ô cách 1 bước, rồi 2 bước, cứ thế xa dần. Lần đầu tới đích chính là đường ngắn nhất.

Lỗi hay gặp là đánh dấu "đã thăm" lúc lấy ô ra khỏi hàng đợi. Từ lúc ô đó được cho vào tới lúc nó được lấy ra, một ô bên cạnh khác kịp cho nó vào thêm lần nữa. Đánh dấu ngay lúc cho vào thì mỗi ô chỉ vào một lần.

DFS cũng đi hết được lưới, hợp với kiểu bài đếm vùng liền nhau, nhưng không cho đường ngắn nhất. Viết đệ quy trên lưới lớn còn dễ `StackOverflowError`, vì độ sâu có thể bằng số ô.

## Dijkstra khi các cạnh có trọng số khác nhau

Nếu đường bộ có đoạn 2 km, có đoạn 50 km thì đường ít bước nhất chưa chắc là đường ngắn nhất. Dijkstra thay hàng đợi thường bằng `PriorityQueue`, luôn lấy ra đỉnh đang gần điểm xuất phát nhất:

```java
// PriorityQueue không "giảm khoá", nên đẩy bản ghi mới và bỏ bản cũ khi lấy ra
PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(x -> x[1]));
pq.offer(new int[]{src, 0});
while (!pq.isEmpty()) {
    int[] cur = pq.poll();
    if (cur[1] > dist[cur[0]]) continue;              // bản ghi cũ
    for (int[] e : adj.get(cur[0]))
        if (cur[1] + e[1] < dist[e[0]]) { dist[e[0]] = cur[1] + e[1]; pq.offer(new int[]{e[0], dist[e[0]]}); }
}
```

Dòng `continue` hay bị hỏi. Tìm được đường ngắn hơn tới một đỉnh thì code đẩy thêm một bản ghi mới, bản cũ vẫn nằm trong heap, nên lúc lấy ra phải bỏ qua nó. Độ phức tạp là O(E log V). Dijkstra cần mọi giá không âm. Có cạnh âm thì chuyển sang Bellman-Ford.

## Topological sort, union-find và cách nhận dạng bài

Còn hai dạng nữa hay gặp. Đề có kiểu "môn A phải học trước môn B" là topological sort: lấy ra những môn không còn phải chờ môn nào, gạch chúng đi, lặp lại. Tới lúc không lấy được nữa mà vẫn còn môn thì các môn đó đang chờ nhau thành vòng. Đề cho cạnh thêm dần rồi hỏi "hai người này đã cùng nhóm chưa" là union-find, mỗi lần hỏi gần như O(1).

```mermaid
flowchart TD
  Q{"Tín hiệu trong đề"} -->|"lưới, vùng liền nhau"| G["BFS/DFS trên lưới"]
  Q -->|"ngắn nhất, không trọng số"| B["BFS theo tầng"]
  Q -->|"ngắn nhất, trọng số không âm"| D["Dijkstra + PriorityQueue"]
  Q -->|"thứ tự có phụ thuộc"| T["Topological sort"]
  Q -->|"cùng nhóm, cạnh thêm dần"| U["Union-find"]
  Q -->|"số cách, min, max, bài con lặp"| P["Quy hoạch động"]
```

Khi phỏng vấn, nói thành lời theo thứ tự này: thấy dấu hiệu gì trong đề, nên chọn cách nào, tốn bao nhiêu. Cây và heap, phần nền của Dijkstra, nằm ở [bài trước](https://steelreed.com/posts/cay-va-heap-cho-phong-van/).

## Bài tập

### Bài 1: Duyệt BFS trên lưới

AI viết BFS tìm đường ngắn nhất và ghi "O(R·C), mỗi ô vào hàng đợi một lần". Đếm thử trên lưới trống 1000×1000 thì có 1.998.001 lượt vào hàng đợi cho 1.000.000 ô. Tìm chỗ sai và sửa.

```java
while (!queue.isEmpty()) {
    int[] cur = queue.poll();
    if (visited[cur[0]][cur[1]]) continue;
    visited[cur[0]][cur[1]] = true;
    for (int[] d : DIRS) {
        int r = cur[0] + d[0], c = cur[1] + d[1];
        if (inside(r, c) && grid[r][c] == 0 && !visited[r][c]) queue.offer(new int[]{r, c, cur[2] + 1});
    }
}
```

::::deep[Lời giải Bài 1]
Ô chỉ được đánh dấu khi lấy ra, nên trong lúc nó còn nằm trong hàng đợi, ô bên cạnh cho nó vào thêm lần nữa. Trên lưới trống, gần như ô nào cũng vào hai lần. Kết quả vẫn đúng, chỉ tốn gấp đôi lượt và gấp đôi chỗ trong hàng đợi.

```java
if (inside(r, c) && grid[r][c] == 0 && !visited[r][c]) {
    visited[r][c] = true;
    queue.offer(new int[]{r, c, cur[2] + 1});
}
```

Nhớ đánh dấu cả ô xuất phát trước khi cho nó vào. Sửa xong còn đúng 1.000.000 lượt.

Bản của AI chưa tệ hẳn là nhờ dòng `continue`. Xoá dòng đó đi thì ô trùng lại sinh ra ô trùng: lưới 14×14, có 196 ô, đã tốn hơn 40 triệu lượt.
::::

### Bài 2: Knapsack 0/1 lấy một món ba lần

Đề là "mỗi món chỉ lấy một lần", sức chứa W = 10, có đúng một món nặng 3, giá 5. AI viết `for (item) for (c = w; c <= W; c++) dp[c] = max(dp[c], dp[c - w] + v)` và ra 15. Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Vòng `c` chạy tăng dần nên lúc tính `dp[6]`, ô `dp[3]` đã có món này rồi: `dp[3] = 5`, `dp[6] = 10`, `dp[9] = 15`. Món đồ được lấy ba lần. Viết như vậy là đúng cho một bài khác, bài cho lấy mỗi món bao nhiêu lần cũng được.

Đảo chiều thành `for (c = W; c >= w; c--)`. Khi đó `dp[c - w]` vẫn là giá trị trước khi xét món này, và kết quả là 5.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| adjacency list | /əˈdʒeɪ.sən.si lɪst/ | danh sách kề | "I'd store the graph as an adjacency list since it's sparse." |
| breadth-first search | /bredθ fɝːst sɝːtʃ/ | tìm kiếm theo chiều rộng | "Breadth-first search gives the shortest path in an unweighted graph." |
| in-degree | /ˈɪn dɪˌɡriː/ | số cạnh đi vào | "Nodes with in-degree zero can start right away." |
| topological order | /ˌtɑː.pəˈlɑː.dʒɪ.kəl ˈɔːr.dɚ/ | thứ tự tô-pô | "If I can't place every node in topological order, there's a cycle." |
| disjoint set | /dɪsˈdʒɔɪnt set/ | tập rời nhau | "A disjoint set union answers connectivity queries almost in constant time." |
| path compression | /pæθ kəmˈpreʃ.ən/ | nén đường đi | "Path compression flattens the tree during find." |
| stale entry | /steɪl ˈen.tri/ | bản ghi cũ | "I skip stale entries instead of decreasing keys." |
| overlapping subproblems | /ˌoʊ.vɚˈlæp.ɪŋ ˈsʌbˌprɑː.bləmz/ | bài con lặp lại | "Overlapping subproblems are the signal for dynamic programming." |
