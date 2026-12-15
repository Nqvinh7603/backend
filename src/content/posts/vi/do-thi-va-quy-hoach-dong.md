---
title: "Luyện phỏng vấn: đồ thị và quy hoạch động trong Java"
description: "Khuôn giải các bài phỏng vấn đồ thị và quy hoạch động: danh sách kề, BFS/DFS trên lưới, topological sort, BFS và Dijkstra cho đường ngắn nhất, union-find; định nghĩa trạng thái DP qua đổi tiền, LIS, LCS, knapsack 0/1, edit distance; kèm bảng nhận dạng tín hiệu trong đề và các bẫy hay gặp."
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
```mermaid
flowchart TD
  Q{"Tín hiệu trong đề"} -->|"lưới, vùng liền nhau"| G["BFS/DFS trên lưới"]
  Q -->|"ngắn nhất, không trọng số"| B["BFS theo tầng"]
  Q -->|"ngắn nhất, trọng số không âm"| D["Dijkstra + PriorityQueue"]
  Q -->|"thứ tự có phụ thuộc"| T["Topological sort"]
  Q -->|"cùng nhóm, cạnh thêm dần"| U["Union-find"]
  Q -->|"số cách, min, max, bài con lặp"| P["Quy hoạch động"]
```

- Đồ thị dùng **danh sách kề**; lưới 2D là đồ thị ngầm, mỗi ô nối 4 ô kề. BFS/DFS: O(V + E).
- Ngắn nhất không trọng số: **BFS**; trọng số không âm: **Dijkstra** + `PriorityQueue`, O(E log V).
- Thứ tự phụ thuộc: **topological sort**; không xếp hết đỉnh là có chu trình. Cạnh thêm dần, hỏi "cùng nhóm không": **union-find**.
- **DP**: bài con lặp lại; định nghĩa `dp[...]` bằng lời trước khi viết công thức.
- Bẫy: đánh dấu visited khi **cho vào** queue; knapsack 0/1 duyệt sức chứa giảm dần.

**Đọc tiếp nếu:** bạn sắp phỏng vấn thuật toán, hoặc duyệt code AI viết có BFS, Dijkstra hay bảng DP.
:::

::::sheet
### Biểu diễn đồ thị
Đồ thị gần như luôn lưu bằng **danh sách kề**. Lưới 2D là đồ thị ngầm: mỗi ô nối 4 ô kề, không cần dựng đồ thị.

| Cách lưu | Bộ nhớ | Dùng khi |
| --- | --- | --- |
| Danh sách kề | O(V + E) | Đồ thị thưa: hầu hết bài |
| Ma trận kề | O(V²) | Đồ thị dày, V nhỏ |

### BFS, DFS và Dijkstra
**BFS** dùng queue, cho đường ngắn nhất theo số cạnh. Cạnh có trọng số không âm thì **Dijkstra** với `PriorityQueue`, O(E log V).

```mermaid
flowchart TD
  A{"Đường ngắn nhất?"} -->|không trọng số| B["BFS theo tầng, O(V + E)"]
  A -->|trọng số không âm| C["Dijkstra + heap, O(E log V)"]
  A -->|có cạnh âm| D["Bellman-Ford, O(V·E)"]
```

### Topological sort và union-find
**Topological sort** (Kahn) xếp thứ tự có phụ thuộc; không xếp hết đỉnh là có chu trình. **Union-find** trả lời "cùng nhóm không" khi cạnh thêm dần, gần O(1).

- Kahn: đỉnh in-degree 0 vào queue, giảm in-degree đỉnh kề
- Union-find: nén đường đi + gộp theo hạng
- Cạnh nối hai đỉnh đã cùng nhóm là cạnh khép chu trình

### Quy hoạch động
Dùng khi đề hỏi **số cách, min/max**, và bài con lặp lại. Định nghĩa `dp[...]` **bằng một câu** trước, rồi mới viết công thức.

| Bài | `dp` nghĩa là | Chuyển |
| --- | --- | --- |
| Leo cầu thang | Số cách tới bậc i | `ways[i-1] + ways[i-2]` |
| Đổi tiền | Ít đồng nhất ra a | `min(dp[a-c] + 1)` |
| Knapsack 0/1 | Giá trị lớn nhất, sức chứa c | c giảm dần |

### Knapsack 0/1 cho đúng
Duyệt sức chứa **từ lớn về nhỏ** để `dp[c - w]` vẫn là giá trị trước khi xét món này. Duyệt xuôi thành dùng một món nhiều lần.

```java
for (int i = 0; i < weight.length; i++)
  for (int c = cap; c >= weight[i]; c--)
    dp[c] = Math.max(dp[c],
        dp[c - weight[i]] + value[i]);
```

### Ghi nhớ
- Nói tín hiệu, kỹ thuật, độ phức tạp trước khi code.
- Memo top-down dễ viết; bảng bottom-up không tràn stack.
- Đổi tiền: "vô cực" là `amount + 1` để khỏi tràn số.
- Knapsack O(n·C) là pseudo-polynomial, C lớn thì không dùng.
### Điểm phỏng vấn
- BFS hay Dijkstra? → Không trọng số: BFS; trọng số không âm: Dijkstra.
- Phát hiện chu trình có hướng? → Kahn không xếp được hết đỉnh.
- Vì sao đổi tiền không tham lam? → `{1, 3, 4}` ra 6: tham lam 3 đồng, đúng 2.
### Lỗi thường gặp
- Đánh dấu visited khi lấy ra khỏi queue thay vì khi cho vào.
- DFS đệ quy trên lưới 300×300 toàn đất: `StackOverflowError`.
- Dùng Dijkstra khi có cạnh âm: kết quả sai.
::::

## 1. Vấn đề

Bài "đổi tiền ít đồng nhất" với mệnh giá `{1, 3, 4}` và số tiền 6: lời giải tham lam AI viết ra 3 đồng (`4 + 1 + 1`), đáp án đúng 2 đồng (`3 + 3`), qua hết test mẫu vì mệnh giá mẫu là `{1, 5, 10}`. Cùng buổi, BFS trên lưới 1000×1000 chạy 40 giây vì một ô bị cho vào queue nhiều lần.

## 2. Ý chính

Nhận dạng tín hiệu trong đề trước, rồi mới chọn kỹ thuật. Với **DP**, quy trình là: định nghĩa `dp[...]` bằng một câu → công thức chuyển → base case → thứ tự điền. **Memo top-down** dễ viết; **bảng bottom-up** không tràn stack và hay rút gọn được bộ nhớ.

| Bài | Trạng thái | Công thức |
| --- | --- | --- |
| Đổi tiền | `dp[a]`: ít đồng nhất để ra a | `min(dp[a - c] + 1)` |
| LIS | `dp[i]`: dãy tăng dài nhất kết thúc ở i | `max(dp[j] + 1)` với `nums[j] < nums[i]` |
| LCS | `dp[i][j]`: LCS của `a[0..i)`, `b[0..j)` | khớp: chéo + 1; không: `max` hai ô |
| Knapsack 0/1 | `dp[c]`: giá trị lớn nhất với sức chứa c | `max(dp[c], dp[c - w] + v)`, c giảm dần |
| Edit distance | `dp[i][j]`: số phép sửa `a[0..i)` thành `b[0..j)` | khớp: chéo; không: `1 + min` ba ô |

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| BFS | ngắn nhất theo số cạnh | cạnh có trọng số khác nhau |
| Dijkstra | trọng số không âm | có cạnh âm (dùng Bellman-Ford) |
| DFS đệ quy | vùng nhỏ, phát hiện chu trình | lưới lớn: độ sâu bằng số ô, tràn stack |
| Tham lam | có chứng minh (lịch không chồng, mệnh giá chuẩn) | chưa chứng minh và chưa thử tìm phản ví dụ |

## 3. Trong Java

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

// Dijkstra: PriorityQueue không "giảm khoá", nên đẩy bản ghi mới và bỏ bản cũ khi lấy ra
PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(x -> x[1]));
pq.offer(new int[]{src, 0});
while (!pq.isEmpty()) {
    int[] cur = pq.poll();
    if (cur[1] > dist[cur[0]]) continue;              // bản ghi cũ
    for (int[] e : adj.get(cur[0]))
        if (cur[1] + e[1] < dist[e[0]]) { dist[e[0]] = cur[1] + e[1]; pq.offer(new int[]{e[0], dist[e[0]]}); }
}
```

Độ phức tạp: đổi tiền O(amount · k); Dijkstra O(E log V). Ngôn ngữ khác: Python có `heapq`, `collections.deque`; Go có `container/heap`.

::::deep[Topological sort, union-find và knapsack]
- **Kahn**: đếm in-degree mỗi đỉnh, cho đỉnh in-degree 0 vào queue, lấy ra và giảm in-degree đỉnh nó trỏ tới. Số đỉnh lấy ra nhỏ hơn n là có chu trình.
- **Union-find**: mỗi nhóm là một cây có gốc đại diện; `find` có nén đường đi, `union` gộp theo hạng, mỗi thao tác gần O(1). Cạnh đầu tiên có hai đầu đã cùng nhóm là cạnh khép chu trình.
- **Knapsack 0/1** với mảng một chiều: duyệt sức chứa **giảm dần** (`for c = W down to w`), để mỗi món chỉ dùng một lần. Duyệt tăng dần thành knapsack không giới hạn.
- **LIS** O(n log n): giữ mảng `tails`, binary search vị trí thay thế.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh test ngẫu nhiên so lời giải với brute force, đổi DFS đệ quy sang BFS, vẽ bảng DP cho input nhỏ.

**Tự kiểm trong code AI viết:**

- [ ] Lời giải tham lam có chứng minh hoặc đã thử phản ví dụ.
- [ ] BFS đánh dấu visited khi cho vào queue, không phải khi lấy ra.
- [ ] Dijkstra bỏ qua bản ghi cũ; không dùng khi có cạnh âm.
- [ ] `dp[...]` có một câu định nghĩa; giá trị "vô cực" không tràn khi cộng.
- [ ] Lưới lớn không dùng DFS đệ quy.

## 5. Bài tập

### Bài 1: Duyệt BFS trên lưới

AI viết BFS tìm đường ngắn nhất, ghi "O(R·C)". Trên lưới 1000×1000 nhiều ô trống, nó chạy rất chậm và tốn bộ nhớ. Tìm lỗi, sửa.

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
Đánh dấu visited khi **lấy ra** nên một ô được cho vào queue bởi mọi hàng xóm trước khi nó được lấy ra: tới 4 bản (8 với 8 hướng). Queue phình nhiều lần, bộ nhớ và thời gian tăng theo.

Sửa: đánh dấu ngay khi cho vào queue.

```java
if (inside(r, c) && grid[r][c] == 0 && !visited[r][c]) {
    visited[r][c] = true;
    queue.offer(new int[]{r, c, cur[2] + 1});
}
```

Ô xuất phát cũng đánh dấu trước khi cho vào queue. Kết quả vẫn đúng ở cả hai bản; chỉ chi phí khác.
::::

### Bài 2: Knapsack 0/1 sai vì chiều duyệt

AI viết `for (item) for (c = w; c <= W; c++) dp[c] = max(dp[c], dp[c - w] + v)` cho bài "mỗi món chỉ lấy một lần", W = 10, món duy nhất nặng 3, giá 5. Kết quả là 15. Giải thích và sửa.

::::deep[Lời giải Bài 2]
Duyệt `c` **tăng dần** thì `dp[c - w]` đã được cập nhật bởi chính món này ở vòng trước: `dp[3] = 5`, `dp[6] = dp[3] + 5 = 10`, `dp[9] = 15`. Món bị lấy ba lần: đó là knapsack không giới hạn.

Sửa: `for (c = W; c >= w; c--)`. Khi đó `dp[c - w]` còn là giá trị **trước** khi xét món này, nên mỗi món tối đa một lần; kết quả là 5.
::::

## Tóm tắt

- Nhận dạng tín hiệu: lưới, ngắn nhất, trọng số, phụ thuộc, nhóm, số cách hay min/max.
- BFS cho số cạnh, Dijkstra cho trọng số không âm, bỏ bản ghi cũ trong heap.
- BFS đánh dấu visited khi cho vào queue.
- DP: định nghĩa `dp[...]` bằng lời trước; tham lam cần chứng minh.
- Knapsack 0/1 trên mảng một chiều: sức chứa giảm dần.

Đọc thêm: [Cây và heap](/posts/cay-va-heap-cho-phong-van).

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
