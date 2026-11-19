---
title: "Luyện phỏng vấn: đồ thị và quy hoạch động trong Java"
description: "Mười một bài phỏng vấn kiểu LeetCode về đồ thị và quy hoạch động: biểu diễn đồ thị, BFS/DFS trên lưới, topological sort, đường đi ngắn nhất bằng BFS và Dijkstra, union-find; nhận dạng quy hoạch động, memo top-down và bảng bottom-up qua leo cầu thang, đổi tiền, LIS, LCS, knapsack 0/1, edit distance. Kèm bảng nhận dạng pattern và code Java 21 đã chạy thử."
date: 2026-11-18
area: dsa
level: mid
kind: practice
series: backend-fundamentals
tags: [graph, bfs, dijkstra, union-find, dynamic-programming, topological-sort]
---

> Cụm bài **Luyện phỏng vấn thuật toán**: [1. Cây và heap](/posts/cay-va-heap-cho-phong-van) · **2. Đồ thị và quy hoạch động**

Mười một bài phỏng vấn hay gặp về đồ thị và quy hoạch động, mỗi bài có đề diễn đạt lại, tín hiệu nhận dạng, lời giải Java 21 đã chạy thử, độ phức tạp và edge case. Cuối bài có bảng "đề nói gì thì dùng kỹ thuật gì" để ôn nhanh. Nên đọc trước [cây và heap](/posts/cay-va-heap-cho-phong-van) (BFS, `PriorityQueue`) và [memoization và tabulation](/posts/bai-tap-de-quy-va-sap-xep).

:::summary
- Đồ thị trong phỏng vấn gần như luôn là **danh sách kề** (adjacency list); lưới 2D là đồ thị ngầm, mỗi ô nối 4 ô xung quanh. BFS/DFS đều O(V + E).
- Đường ngắn nhất: không trọng số thì **BFS**; trọng số không âm thì **Dijkstra** với `PriorityQueue`, O(E log V).
- Thứ tự có phụ thuộc ("môn tiên quyết") là **topological sort**; không xếp được hết đỉnh nghĩa là có chu trình.
- Hỏi "có cùng nhóm không" khi cạnh được thêm dần: **union-find**, gần O(1) mỗi thao tác.
- Quy hoạch động = bài toán con lặp lại + đáp án lớn dựng từ đáp án nhỏ. Viết trạng thái `dp[...]` bằng lời trước, rồi mới viết công thức.
- Bẫy số 1: đánh dấu visited khi **lấy ra** khỏi queue (phải đánh dấu khi **cho vào**); knapsack 0/1 duyệt dung lượng xuôi thành dùng một món nhiều lần.

**Hình dung:** đồ thị là bản đồ đường phố: BFS là vết dầu loang từ một điểm, Dijkstra là loang theo thời gian đi thật. Quy hoạch động là điền bảng tính: mỗi ô dùng vài ô đã điền trước nó.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  Q{"Tín hiệu trong đề"} -->|"Lưới, vùng liền nhau"| G["BFS/DFS trên lưới"]
  Q -->|"Ngắn nhất, không trọng số"| B["BFS theo tầng"]
  Q -->|"Ngắn nhất, trọng số không âm"| D["Dijkstra + PriorityQueue"]
  Q -->|"Thứ tự có phụ thuộc"| T["Topological sort, Kahn"]
  Q -->|"Cùng nhóm, cạnh thêm dần"| U["Union-find"]
  Q -->|"Số cách, min, max, bài con lặp"| P["Quy hoạch động"]
  P --> P1["Memo top-down"]
  P --> P2["Bảng bottom-up"]
```

## 1. Biểu diễn đồ thị, BFS và DFS

**Ý chính:** đồ thị là tập đỉnh và cạnh. Gần như mọi bài phỏng vấn dùng danh sách kề `List<List<Integer>>`; BFS dùng queue và cho đường ngắn nhất theo số cạnh, DFS dùng stack hoặc đệ quy và hợp với việc tìm vùng, chu trình.

| Cách lưu | Bộ nhớ | Hỏi "u nối v?" | Duyệt hàng xóm | Dùng khi |
| --- | --- | --- | --- | --- |
| Danh sách kề | O(V + E) | O(bậc của u) | O(bậc của u) | đồ thị thưa: hầu hết bài thật |
| Ma trận kề | O(V²) | O(1) | O(V) | đồ thị dày, V nhỏ (vài nghìn) |
| Danh sách cạnh | O(E) | O(E) | O(E) | đầu vào của Kruskal, union-find |

Lưới 2D không cần dựng đồ thị: hàng xóm của ô `(r, c)` là bốn ô `(r ± 1, c)`, `(r, c ± 1)` còn nằm trong lưới.

### 1.1. Đếm số đảo (tương tự LeetCode 200)

**Đề:** cho lưới ký tự `'1'` (đất) và `'0'` (nước), đếm số đảo; một đảo là các ô đất nối nhau theo chiều ngang hoặc dọc.

**Ý tưởng:** duyệt từng ô; gặp ô đất chưa thăm thì tăng bộ đếm và loang (BFS) để xoá cả đảo về `'0'`. Mỗi ô bị thăm đúng một lần.

::::deep[Lời giải đếm số đảo bằng BFS]
```java
static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

static int numIslands(char[][] grid) {
    if (grid.length == 0) return 0;
    int rows = grid.length, cols = grid[0].length, count = 0;
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
            if (grid[r][c] != '1') continue;
            count++;
            Deque<int[]> queue = new ArrayDeque<>();
            queue.offer(new int[]{r, c});
            grid[r][c] = '0';                       // mark when enqueued, not when polled
            while (!queue.isEmpty()) {
                int[] cell = queue.poll();
                for (int[] d : DIRS) {
                    int nr = cell[0] + d[0], nc = cell[1] + d[1];
                    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] == '1') {
                        grid[nr][nc] = '0';
                        queue.offer(new int[]{nr, nc});
                    }
                }
            }
        }
    }
    return count;
}
```

Lời giải sửa thẳng vào `grid`. Nếu đề không cho sửa đầu vào thì dùng mảng `boolean[][] visited`, và nói rõ điều này với người phỏng vấn.
::::

**Độ phức tạp:** O(R·C) thời gian, O(min(R, C)) tới O(R·C) cho queue.

**Edge case:** lưới rỗng; toàn nước; hai ô chéo nhau là **hai** đảo; lưới 1000×1000 toàn đất.

:::pitfall[DFS đệ quy trên lưới lớn làm tràn stack]{level=mid}
DFS đệ quy là lời giải ngắn nhất cho bài đảo, nhưng độ sâu đệ quy có thể bằng số ô đất. Mình đo trên JDK 21, stack mặc định: lưới 100×100 toàn đất chạy được, 300×300 đã ném `StackOverflowError`; 1000×1000 chỉ chạy khi tăng `-Xss64m`. Bản BFS ở trên chạy 1000×1000 bình thường. Trong phỏng vấn, viết DFS cũng được nhưng nên nói giới hạn này.
:::

:::pitfall[Đánh dấu visited khi lấy ra khỏi queue]{level=mid}
Nếu chỉ đánh dấu một ô khi `poll()` nó ra, cùng một ô có thể được `offer` nhiều lần từ nhiều hàng xóm trước khi tới lượt. Kết quả vẫn đúng nhưng queue phình to, thời gian có thể gấp vài lần. Với bài đường ngắn nhất có trọng số thì đây là chỗ sinh bug. Quy tắc: đánh dấu **ngay khi cho vào queue**.
:::

### 1.2. Đường ngắn nhất trong ma trận nhị phân (tương tự LeetCode 1091)

**Đề:** lưới vuông n×n gồm 0 (đi được) và 1 (bị chặn). Tìm số ô trên đường ngắn nhất từ góc trên trái tới góc dưới phải, đi được theo 8 hướng; không có đường thì trả -1.

**Ý tưởng:** mọi bước có giá như nhau, nên **BFS theo tầng** cho đáp án: lần đầu chạm đích chính là đường ngắn nhất. Đếm tầng giống bài duyệt cây theo tầng.

::::deep[Lời giải BFS trên lưới 8 hướng]
```java
static int shortestPathBinaryMatrix(int[][] grid) {
    int n = grid.length;
    if (grid[0][0] == 1 || grid[n - 1][n - 1] == 1) return -1;
    Deque<int[]> queue = new ArrayDeque<>();
    queue.offer(new int[]{0, 0});
    grid[0][0] = 1;                                     // visited
    for (int dist = 1; !queue.isEmpty(); dist++) {
        for (int size = queue.size(); size > 0; size--) {
            int[] cell = queue.poll();
            if (cell[0] == n - 1 && cell[1] == n - 1) return dist;
            for (int dr = -1; dr <= 1; dr++) {
                for (int dc = -1; dc <= 1; dc++) {
                    int r = cell[0] + dr, c = cell[1] + dc;
                    if (r >= 0 && r < n && c >= 0 && c < n && grid[r][c] == 0) {
                        grid[r][c] = 1;
                        queue.offer(new int[]{r, c});
                    }
                }
            }
        }
    }
    return -1;
}
```
::::

**Độ phức tạp:** O(n²) thời gian và bộ nhớ.

**Edge case:** ô đầu hoặc ô cuối bị chặn; lưới 1×1 (đáp án 1); không có đường.

## 2. Topological sort: thứ tự có phụ thuộc

**Ý chính:** topological sort xếp các đỉnh của đồ thị có hướng sao cho mọi cạnh `u → v` có `u` đứng trước `v`. Chỉ làm được khi đồ thị **không có chu trình** (DAG), nên nó cũng là cách phát hiện chu trình.

Thuật toán Kahn: đếm số cạnh đi vào (in-degree) của mỗi đỉnh, cho các đỉnh in-degree 0 vào queue, lấy ra từng đỉnh và giảm in-degree các đỉnh nó trỏ tới. Ngoài đời: Maven sắp thứ tự build các module theo phụ thuộc, Spring tạo bean theo phụ thuộc và báo lỗi khi có vòng.

### 2.1. Thứ tự học các môn (tương tự LeetCode 207, 210)

**Đề:** có `n` môn, danh sách cặp `{a, b}` nghĩa là phải học `b` trước `a`. Trả về một thứ tự học hết các môn, hoặc mảng rỗng nếu không thể.

```java
static int[] findOrder(int numCourses, int[][] prerequisites) {
    List<List<Integer>> next = new ArrayList<>();
    for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
    int[] indegree = new int[numCourses];
    for (int[] p : prerequisites) {          // p = {course, prerequisite}
        next.get(p[1]).add(p[0]);
        indegree[p[0]]++;
    }
    Deque<Integer> ready = new ArrayDeque<>();
    for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) ready.offer(i);
    int[] order = new int[numCourses];
    int taken = 0;
    while (!ready.isEmpty()) {
        int course = ready.poll();
        order[taken++] = course;
        for (int after : next.get(course)) {
            if (--indegree[after] == 0) ready.offer(after);
        }
    }
    return taken == numCourses ? order : new int[0];   // fewer => there is a cycle
}
```

**Độ phức tạp:** O(V + E) thời gian và bộ nhớ.

**Edge case:** không có điều kiện nào (mọi thứ tự đều đúng); chu trình hai môn; môn tự phụ thuộc chính nó `{0, 0}`. Đáp án thường không duy nhất, nên test kiểm tra "thứ tự hợp lệ" chứ không so một mảng cố định.

## 3. Đường đi ngắn nhất có trọng số: Dijkstra

**Ý chính:** khi cạnh có trọng số **không âm**, Dijkstra luôn mở rộng đỉnh có khoảng cách tạm nhỏ nhất, lấy bằng min-heap. Với `PriorityQueue` không có thao tác "giảm khoá", ta đẩy bản ghi mới và **bỏ qua bản ghi cũ** khi lấy ra.

### 3.1. Thời gian lan tín hiệu trong mạng (tương tự LeetCode 743)

**Đề:** mạng có `n` nút đánh số 1..n và các cạnh có hướng `{u, v, w}` (tín hiệu đi từ u tới v mất w). Phát tín hiệu từ nút `k`; trả về thời gian để mọi nút nhận được, hoặc -1 nếu có nút không bao giờ nhận.

**Ý tưởng:** chạy Dijkstra từ `k`, đáp án là khoảng cách lớn nhất; còn nút nào vô cực thì trả -1.

::::deep[Lời giải Dijkstra với PriorityQueue]
```java
static int networkDelayTime(int[][] times, int n, int k) {
    List<List<int[]>> adj = new ArrayList<>();
    for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
    for (int[] t : times) adj.get(t[0]).add(new int[]{t[1], t[2]});   // u -> (v, w)

    int[] dist = new int[n + 1];
    Arrays.fill(dist, Integer.MAX_VALUE);
    dist[k] = 0;
    PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1])); // (node, dist)
    pq.offer(new int[]{k, 0});
    while (!pq.isEmpty()) {
        int[] top = pq.poll();
        int u = top[0], d = top[1];
        if (d > dist[u]) continue;                    // stale entry, a shorter path was found
        for (int[] edge : adj.get(u)) {
            int v = edge[0], nd = d + edge[1];
            if (nd < dist[v]) {
                dist[v] = nd;
                pq.offer(new int[]{v, nd});
            }
        }
    }
    int worst = 0;
    for (int i = 1; i <= n; i++) {
        if (dist[i] == Integer.MAX_VALUE) return -1;
        worst = Math.max(worst, dist[i]);
    }
    return worst;
}
```

Test có một trường hợp đi đường vòng ba cạnh (tổng 3) rẻ hơn cạnh thẳng (10): đó là chỗ BFS thường sẽ sai.
::::

**Độ phức tạp:** O(E log V) thời gian (heap có thể chứa tới E bản ghi, log E = O(log V)), O(V + E) bộ nhớ.

**Edge case:** nút không tới được; chỉ một nút; nhiều cạnh song song giữa hai nút.

:::pitfall[Dijkstra cho kết quả sai khi có cạnh âm]{level=senior}
Dijkstra giả định một đỉnh đã lấy ra khỏi heap thì khoảng cách của nó đã chốt. Một cạnh âm phía sau có thể làm đường dài hơn trở nên rẻ hơn, phá giả định đó. Có cạnh âm thì dùng Bellman-Ford, O(V·E), cũng là cách phát hiện chu trình âm. Trong thực tế (giá, độ trễ, khoảng cách) trọng số hiếm khi âm, nhưng nên nói điều kiện này khi trình bày.
:::

## 4. Union-find: gộp nhóm dần dần

**Ý chính:** union-find (disjoint set union) giữ các nhóm rời nhau, mỗi nhóm là một cây có gốc đại diện. `find` tìm gốc, `union` nối hai gốc. Thêm **nén đường đi** và **gộp theo hạng** thì mỗi thao tác gần như O(1) (chính xác là O(α(n)), α tăng cực chậm).

### 4.1. Cạnh thừa tạo chu trình (tương tự LeetCode 684)

**Đề:** một cây n đỉnh được thêm đúng một cạnh nên có một chu trình. Cho danh sách cạnh theo thứ tự, trả về cạnh xuất hiện cuối cùng mà bỏ nó đi thì còn lại một cây.

**Ý tưởng:** thêm từng cạnh vào union-find. Cạnh đầu tiên mà hai đầu **đã cùng nhóm** là cạnh khép chu trình.

::::deep[Lời giải union-find với nén đường đi và gộp theo hạng]
```java
static class UnionFind {
    private final int[] parent, rank;
    UnionFind(int n) {
        parent = new int[n];
        rank = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
    }
    int find(int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];          // path halving
            x = parent[x];
        }
        return x;
    }
    boolean union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;                 // already connected
        if (rank[ra] < rank[rb]) { int t = ra; ra = rb; rb = t; }
        parent[rb] = ra;                            // attach the shorter tree under the taller
        if (rank[ra] == rank[rb]) rank[ra]++;
        return true;
    }
}

static int[] findRedundantConnection(int[][] edges) {
    UnionFind uf = new UnionFind(edges.length + 1);
    for (int[] e : edges) if (!uf.union(e[0], e[1])) return e;
    return new int[0];
}
```

`find` ở đây dùng "path halving" (trỏ mỗi nút lên ông của nó), một dạng nén đường đi không cần đệ quy.
::::

**Độ phức tạp:** O(E·α(V)), coi như O(E).

**Edge case:** chu trình nằm ở cuối danh sách; đỉnh đánh số từ 1 nên mảng cần `n + 1` ô.

:::tradeoff[Union-find hay BFS/DFS cho bài thành phần liên thông]{level=senior}
- **BFS/DFS**: đồ thị cố định, hỏi một lần. O(V + E), lấy được cả đường đi.
- **Union-find**: cạnh đến dần (luồng sự kiện "A kết bạn B") và hỏi "cùng nhóm không" xen kẽ. Không cần dựng lại đồ thị. Đổi lại, không xoá cạnh được và không cho biết đường đi.
:::

## 5. Quy hoạch động

**Ý chính:** dùng quy hoạch động (DP) khi đề hỏi **số cách**, **min/max**, hoặc **có làm được không**, và lựa chọn ở bước này chỉ phụ thuộc vào kết quả các bài con nhỏ hơn đã tính. Quy trình: định nghĩa `dp[...]` bằng một câu tiếng Việt, viết công thức chuyển, chọn base case, chọn thứ tự điền.

Hai cách cài: **memo top-down** (đệ quy và nhớ kết quả) và **bảng bottom-up** (vòng lặp điền từ nhỏ lên). So sánh chi tiết đã có ở bài [thực hành đệ quy](/posts/bai-tap-de-quy-va-sap-xep); ở đây chỉ nhớ: memo dễ viết từ công thức, bảng bottom-up không tràn stack và hay rút gọn được bộ nhớ.

| Bài | Trạng thái `dp` | Công thức chuyển | Độ phức tạp |
| --- | --- | --- | --- |
| Leo cầu thang | `ways[i]` = số cách tới bậc i | `ways[i-1] + ways[i-2]` | O(n), O(1) bộ nhớ |
| Đổi tiền | `dp[a]` = ít đồng nhất để ra a | `min(dp[a - c] + 1)` | O(amount · số loại) |
| LIS | `dp[i]` = dãy tăng dài nhất kết thúc ở i | `max(dp[j] + 1)`, `nums[j] < nums[i]` | O(n²), hoặc O(n log n) |
| LCS | `dp[i][j]` = LCS của `a[0..i)`, `b[0..j)` | khớp: `dp[i-1][j-1] + 1`, không: `max` hai ô | O(m·n) |
| Knapsack 0/1 | `dp[c]` = giá trị lớn nhất với sức chứa c | `max(dp[c], dp[c - w] + v)`, c **giảm dần** | O(n · C) |
| Edit distance | `dp[i][j]` = số phép sửa `a[0..i)` thành `b[0..j)` | khớp: chéo, không: `1 + min` ba ô | O(m·n) |

### 5.1. Leo cầu thang (tương tự LeetCode 70)

**Đề:** mỗi bước leo 1 hoặc 2 bậc; có bao nhiêu cách leo tới bậc n?

**Ý tưởng:** bước cuối là 1 bậc (từ n-1) hoặc 2 bậc (từ n-2), nên `ways(n) = ways(n-1) + ways(n-2)`, chính là Fibonacci. Chỉ cần giữ hai số gần nhất.

```java
static int climbStairs(int n) {
    int prev = 1, cur = 1;                 // ways(0), ways(1)
    for (int i = 2; i <= n; i++) {
        int next = prev + cur;
        prev = cur;
        cur = next;
    }
    return cur;
}
```

**Độ phức tạp:** O(n) thời gian, O(1) bộ nhớ. **Edge case:** n = 1; n = 45 vẫn vừa `int` (1.836.311.903), lớn hơn thì cần `long`.

### 5.2. Đổi tiền ít đồng nhất (tương tự LeetCode 322)

**Đề:** cho các mệnh giá (mỗi loại dùng không giới hạn) và số tiền `amount`, tìm số đồng ít nhất để ra đúng số tiền, hoặc -1 nếu không thể.

**Ý tưởng:** đồng cuối cùng là một mệnh giá `c` nào đó, phần còn lại `a - c` phải dùng ít đồng nhất: `dp[a] = min(dp[a - c] + 1)`. Khởi tạo bằng `amount + 1` làm "vô cực" để `+1` không tràn số.

```java
static int coinChange(int[] coins, int amount) {
    int[] dp = new int[amount + 1];                // dp[a] = fewest coins for amount a
    Arrays.fill(dp, amount + 1);                   // "infinity" that cannot overflow
    dp[0] = 0;
    for (int a = 1; a <= amount; a++) {
        for (int c : coins) {
            if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
        }
    }
    return dp[amount] > amount ? -1 : dp[amount];
}
```

::::deep[Cùng bài, viết kiểu memo top-down]
```java
static int coinChangeMemo(int[] coins, int amount) {
    int[] memo = new int[amount + 1];
    Arrays.fill(memo, -2);                         // -2 = not computed yet
    return minCoins(coins, amount, memo);
}
private static int minCoins(int[] coins, int rest, int[] memo) {
    if (rest == 0) return 0;
    if (memo[rest] != -2) return memo[rest];
    int best = Integer.MAX_VALUE;
    for (int c : coins) {
        if (c > rest) continue;
        int sub = minCoins(coins, rest - c, memo);
        if (sub >= 0) best = Math.min(best, sub + 1);
    }
    return memo[rest] = (best == Integer.MAX_VALUE ? -1 : best);
}
```

Phải phân biệt "chưa tính" (-2) với "không thể" (-1), nếu không các trạng thái không thể sẽ bị tính lại mãi. Với `amount` lớn (cỡ 10⁵ với đồng 1), độ sâu đệ quy bằng `amount` và dễ tràn stack: lý do bản bottom-up là lựa chọn mặc định.
::::

**Độ phức tạp:** O(amount · k) thời gian với k loại tiền, O(amount) bộ nhớ.

**Edge case:** `amount = 0` trả 0; không ra được (`[2]`, 3) trả -1.

:::pitfall[Tham lam chọn đồng lớn nhất trước không cho đáp án ít đồng nhất]{level=mid}
Với mệnh giá `{1, 3, 4}` và số tiền 6, chọn đồng lớn nhất trước ra `4 + 1 + 1` (3 đồng), trong khi đáp án là `3 + 3` (2 đồng). Tham lam chỉ đúng với một số hệ tiền đặc biệt (như tiền thật), không đúng tổng quát. Khi phỏng vấn, đưa ngay phản ví dụ này để giải thích vì sao cần DP.
:::

### 5.3. Dãy con tăng dài nhất (tương tự LeetCode 300)

**Đề:** cho mảng số nguyên, tìm độ dài dãy con tăng ngặt dài nhất (dãy con giữ thứ tự nhưng không cần liền nhau).

**Ý tưởng O(n²):** `dp[i]` = độ dài dãy tăng dài nhất **kết thúc tại i** = 1 + max `dp[j]` với `j < i` và `nums[j] < nums[i]`. **Ý tưởng O(n log n):** giữ `tails[len - 1]` = phần tử cuối nhỏ nhất của một dãy tăng dài `len`; mỗi số mới tìm nhị phân chỗ thay vào.

```java
static int lengthOfLIS(int[] nums) {
    int[] tails = new int[nums.length];            // tails[len-1] = smallest tail of an increasing run of length len
    int size = 0;
    for (int x : nums) {
        int lo = 0, hi = size;
        while (lo < hi) {                          // first tail >= x
            int mid = (lo + hi) >>> 1;
            if (tails[mid] < x) lo = mid + 1; else hi = mid;
        }
        tails[lo] = x;
        if (lo == size) size++;
    }
    return size;
}
```

::::deep[Bản O(n²) và cách kiểm chứng hai bản khớp nhau]
```java
static int lisQuadratic(int[] nums) {
    int[] dp = new int[nums.length];               // dp[i] = LIS ending at i
    int best = 0;
    for (int i = 0; i < nums.length; i++) {
        dp[i] = 1;
        for (int j = 0; j < i; j++) if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
        best = Math.max(best, dp[i]);
    }
    return best;
}
```

Mình chạy cả hai bản trên 500 mảng ngẫu nhiên (độ dài 0 tới 29, giá trị -20 tới 19, có nhiều số trùng): kết quả khớp hết. Lưu ý `tails` **không phải** là một dãy tăng thật trong mảng, chỉ có độ dài là đúng. Tìm nhị phân "phần tử đầu tiên ≥ x" là biến thể lower bound ở bài [tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan).
::::

**Độ phức tạp:** O(n log n) thời gian, O(n) bộ nhớ. **Edge case:** mảng rỗng (0); toàn số bằng nhau (1, vì phải tăng ngặt).

### 5.4. Dãy con chung dài nhất (tương tự LeetCode 1143)

**Đề:** cho hai chuỗi, tìm độ dài dãy con chung dài nhất (LCS).

**Ý tưởng:** xét ký tự cuối của hai tiền tố. Khớp thì cả hai cùng góp vào LCS: `dp[i-1][j-1] + 1`. Không khớp thì bỏ ký tự cuối của một trong hai chuỗi: `max(dp[i-1][j], dp[i][j-1])`.

```java
static int longestCommonSubsequence(String a, String b) {
    int m = a.length(), n = b.length();
    int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = LCS of a[0..i) and b[0..j)
    for (int i = 1; i <= m; i++) {
        for (int j = 1; j <= n; j++) {
            dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                    ? dp[i - 1][j - 1] + 1
                    : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
    }
    return dp[m][n];
}
```

**Độ phức tạp:** O(m·n) thời gian và bộ nhớ; chỉ cần độ dài thì giữ hai hàng, còn O(n). **Edge case:** một chuỗi rỗng; không có ký tự chung. LCS là nền của công cụ `diff`.

### 5.5. Knapsack 0/1 và chia mảng thành hai nửa bằng nhau (tương tự LeetCode 416)

**Đề:** (a) knapsack 0/1 kinh điển: mỗi món có khối lượng và giá trị, mỗi món lấy **tối đa một lần**, tìm tổng giá trị lớn nhất với sức chứa C. (b) cho mảng số dương, kiểm tra có chia được thành hai phần tổng bằng nhau.

**Ý tưởng:** `dp[c]` = giá trị lớn nhất với sức chứa c. Với mỗi món, duyệt c **từ lớn về nhỏ** để `dp[c - w]` vẫn là giá trị **trước khi** xét món này. Bài (b) là knapsack với câu hỏi "có đạt đúng tổng/2 không".

```java
static int knapsack(int[] weight, int[] value, int capacity) {
    int[] dp = new int[capacity + 1];              // dp[c] = best value with capacity c
    for (int i = 0; i < weight.length; i++) {
        for (int c = capacity; c >= weight[i]; c--) {   // backwards: each item used at most once
            dp[c] = Math.max(dp[c], dp[c - weight[i]] + value[i]);
        }
    }
    return dp[capacity];
}
```

::::deep[Lời giải chia mảng thành hai nửa bằng nhau]
```java
static boolean canPartition(int[] nums) {
    int sum = Arrays.stream(nums).sum();
    if (sum % 2 == 1) return false;
    int target = sum / 2;
    boolean[] reach = new boolean[target + 1];
    reach[0] = true;
    for (int x : nums) {
        for (int s = target; s >= x; s--) reach[s] |= reach[s - x];
    }
    return reach[target];
}
```

`reach[s]` = có chọn được một tập con tổng đúng bằng s không. Tổng lẻ thì trả `false` ngay.
::::

**Độ phức tạp:** O(n·C) thời gian, O(C) bộ nhớ. Đây là "pseudo-polynomial": C lớn (10⁹) thì không dùng được.

**Edge case:** không món nào vừa; một món, sức chứa đủ cho hai món (test xác nhận chỉ lấy một lần).

:::pitfall[Knapsack 0/1 duyệt sức chứa từ nhỏ lên thành dùng một món nhiều lần]{level=mid}
Với mảng một chiều, nếu vòng `c` chạy tăng dần thì `dp[c - w]` có thể đã chứa chính món đang xét, nghĩa là món đó được lấy lại lần nữa. Đó là knapsack **không giới hạn** (unbounded), đúng cho bài đổi tiền nhưng sai cho 0/1. Test của mình: một món nặng 2 giá 10, sức chứa 4: duyệt giảm dần ra 10 (đúng), duyệt tăng dần sẽ ra 20.
:::

### 5.6. Khoảng cách chỉnh sửa (tương tự LeetCode 72)

**Đề:** cho hai chuỗi, tìm số phép tối thiểu (chèn, xoá, thay một ký tự) để biến chuỗi thứ nhất thành chuỗi thứ hai.

**Ý tưởng:** ký tự cuối khớp thì không tốn gì: `dp[i-1][j-1]`. Không khớp thì 1 + nhỏ nhất của thay (chéo), xoá (`dp[i-1][j]`), chèn (`dp[i][j-1]`). Base case: biến tiền tố dài i thành chuỗi rỗng tốn i phép xoá.

::::deep[Lời giải edit distance]
```java
static int minDistance(String a, String b) {
    int m = a.length(), n = b.length();
    int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = edits to turn a[0..i) into b[0..j)
    for (int i = 0; i <= m; i++) dp[i][0] = i;     // delete everything
    for (int j = 0; j <= n; j++) dp[0][j] = j;     // insert everything
    for (int i = 1; i <= m; i++) {
        for (int j = 1; j <= n; j++) {
            if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
            else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1],              // replace
                                Math.min(dp[i - 1][j], dp[i][j - 1])); // delete, insert
        }
    }
    return dp[m][n];
}
```

Kết quả test: `horse → ros` = 3, `intention → execution` = 5, `"" → abc` = 3, hai chuỗi giống nhau = 0.
::::

**Độ phức tạp:** O(m·n) thời gian, O(m·n) bộ nhớ (rút được về O(n)). Dùng trong gợi ý sửa chính tả, tìm kiếm mờ (fuzzy search).

## 6. Bảng nhận dạng pattern

**Ý chính:** đọc đề, tìm tín hiệu, chọn kỹ thuật, nói độ phức tạp **trước khi** code. Bảng này gom cả hai bài trong cụm.

| Tín hiệu trong đề | Kỹ thuật | Độ phức tạp điển hình |
| --- | --- | --- |
| Tính chất của cả cây (cao, đường kính, LCA) | đệ quy "hỏi hai con" | O(n) |
| "theo tầng", "gần gốc nhất", đường ngắn nhất không trọng số | BFS | O(V + E) |
| Lưới, đếm vùng, loang | BFS/DFS trên lưới | O(R·C) |
| Thứ tự có phụ thuộc, phát hiện chu trình có hướng | topological sort (Kahn) | O(V + E) |
| Đường ngắn nhất, trọng số không âm | Dijkstra + heap | O(E log V) |
| "cùng nhóm không", cạnh thêm dần | union-find | gần O(1) mỗi thao tác |
| K lớn nhất, K nhỏ nhất, gộp K dãy | heap kích thước K | O(n log K) |
| Median, phần tử giữa của luồng | hai heap | O(log n) mỗi lần thêm |
| Lân cận ≤ x, ≥ x trên tập thay đổi | `TreeMap` | O(log n) |
| Số cách, min/max, "có làm được không", bài con lặp | quy hoạch động | số trạng thái × chi phí mỗi trạng thái |
| Hai chuỗi, so khớp tiền tố | DP hai chiều (LCS, edit distance) | O(m·n) |
| Chọn hoặc bỏ mỗi món, có giới hạn tổng | knapsack | O(n · C) |

## Bài tập

### Bài 1: Cam thối lan (tương tự LeetCode 994)

**Đề:** lưới gồm 0 (trống), 1 (cam tươi), 2 (cam thối). Mỗi phút, cam thối làm thối các cam tươi kề cạnh. Trả về số phút để không còn cam tươi, hoặc -1 nếu không thể.

::::deep[Lời giải Bài 1: BFS nhiều nguồn]
Cho **tất cả** cam thối vào queue ngay từ đầu (BFS nhiều nguồn), mỗi tầng BFS là một phút. Đếm số cam tươi để biết khi nào xong và phát hiện cam không bao giờ bị lan tới.

```java
static int orangesRotting(int[][] grid) {
    int rows = grid.length, cols = grid[0].length, fresh = 0;
    Deque<int[]> queue = new ArrayDeque<>();
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < cols; c++) {
            if (grid[r][c] == 2) queue.offer(new int[]{r, c});   // every rotten orange is a source
            else if (grid[r][c] == 1) fresh++;
        }
    int minutes = 0;
    while (fresh > 0 && !queue.isEmpty()) {
        for (int size = queue.size(); size > 0; size--) {
            int[] cell = queue.poll();
            for (int[] d : DIRS) {
                int r = cell[0] + d[0], c = cell[1] + d[1];
                if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c] == 1) {
                    grid[r][c] = 2;
                    fresh--;
                    queue.offer(new int[]{r, c});
                }
            }
        }
        minutes++;
    }
    return fresh == 0 ? minutes : -1;
}
```

O(R·C). Edge case: không có cam tươi (0 phút), có cam tươi nhưng không có cam thối (-1).
::::

### Bài 2: Trộm nhà dọc phố (tương tự LeetCode 198)

**Đề:** các nhà trên một dãy phố có số tiền cho trước; không được lấy hai nhà kề nhau. Tìm tổng tiền lớn nhất.

::::deep[Lời giải Bài 2: DP hai trạng thái]
Ở mỗi nhà chỉ có hai trạng thái: lấy hoặc bỏ. Lấy nhà này thì nhà trước phải bỏ; bỏ nhà này thì lấy tốt nhất của hai trạng thái trước.

```java
static int rob(int[] nums) {
    int skip = 0, take = 0;            // best so far if we skipped / took the previous house
    for (int x : nums) {
        int newTake = skip + x;
        skip = Math.max(skip, take);
        take = newTake;
    }
    return Math.max(skip, take);
}
```

O(n) thời gian, O(1) bộ nhớ. `[1, 2, 3, 1]` ra 4, `[2, 7, 9, 3, 1]` ra 12, mảng rỗng ra 0.
::::

::::deep[Cách mình chạy thử tất cả lời giải]
Mọi lời giải nằm trong một file `GraphsDp.java` có hàm `main` tự kiểm tra, chạy bằng `java GraphsDp.java` trên JDK 21. Kết quả: `passed=55 failed=0`.

- Đảo: ví dụ 1 đảo và 3 đảo, toàn nước, hai ô chéo (2 đảo), lưới 1000×1000 toàn đất (1 đảo, không tràn stack với BFS).
- Môn học: kiểm tra thứ tự trả về **thoả mọi điều kiện** thay vì so mảng cố định; chu trình hai môn; không điều kiện; tự phụ thuộc.
- BFS lưới: 2×2 chéo (2), đường vòng 3×3 (4), ô đầu bị chặn, 1×1, không có đường.
- Dijkstra: ví dụ cơ bản (2), nút không tới được (-1), đường vòng ba cạnh rẻ hơn cạnh thẳng (3), một nút (0).
- Union-find: chu trình tam giác, chu trình ở giữa danh sách.
- DP: cầu thang 1, 2, 5, 45; đổi tiền cả hai bản với `{1, 3, 4}` → 6 (phản ví dụ tham lam); LIS hai bản khớp trên 500 mảng ngẫu nhiên; LCS; knapsack và bài chia mảng; edit distance bốn ca.
- Đo riêng giới hạn stack của DFS đệ quy trên lưới toàn đất: 100×100 chạy, 300×300 `StackOverflowError`, 1000×1000 chạy với `-Xss64m`.
::::

## Ghi nhớ

- Giải thích được vì sao BFS cho đường ngắn nhất khi không có trọng số, và khi nào phải đổi sang Dijkstra.
- Viết được Kahn và biết dùng nó để phát hiện chu trình.
- Viết được union-find có nén đường đi và gộp theo hạng trong năm phút.
- Định nghĩa được `dp[...]` bằng một câu trước khi viết công thức, cho cả sáu bài DP.
- Nhìn bảng pattern và nói được kỹ thuật cùng độ phức tạp cho một đề mới.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao BFS tìm được đường ngắn nhất trên đồ thị không trọng số còn DFS thì không?]{level=junior}
**Vì BFS thăm đỉnh theo đúng thứ tự khoảng cách: hết các đỉnh cách 1 cạnh, rồi tới 2 cạnh, nên lần đầu gặp đích là qua ít cạnh nhất.**

DFS đi sâu theo một nhánh, có thể tới đích bằng đường vòng rất dài trước khi thử đường ngắn. Muốn DFS ra đường ngắn nhất thì phải thử mọi đường, tốn hàm mũ.
:::

:::interview[Lưu đồ thị bằng danh sách kề hay ma trận kề?]{level=junior}
**Hầu hết dùng danh sách kề: bộ nhớ O(V + E) và duyệt hàng xóm đúng bằng số hàng xóm. Ma trận kề chỉ đáng khi đồ thị dày và V nhỏ.**

Ma trận tốn O(V²): một triệu đỉnh là 10¹² ô, không thể. Đổi lại, nó trả lời "u nối v không" trong O(1).
:::

### Mid

:::interview[Phát hiện chu trình trong đồ thị có hướng thế nào?]{level=mid}
**Chạy Kahn: nếu số đỉnh lấy ra ít hơn V thì có chu trình. Hoặc DFS ba màu: gặp lại một đỉnh đang "xám" (đang nằm trên đường đi hiện tại) là có chu trình.**

Với đồ thị vô hướng thì đơn giản hơn: union-find, hoặc DFS gặp một đỉnh đã thăm mà không phải cha trực tiếp.
:::

:::interview[Làm sao nhận ra một bài là quy hoạch động?]{level=mid}
**Hai dấu hiệu: đề hỏi số cách, min/max hoặc có làm được không; và lời giải ngây thơ bằng đệ quy gọi lại cùng một bài con nhiều lần.**

Cách làm: viết đệ quy vét cạn trước, xem tham số nào xác định một bài con (đó là trạng thái), thêm memo. Sau đó, nếu cần, chuyển sang bảng bottom-up và rút gọn bộ nhớ. Nếu một lựa chọn cục bộ luôn đúng (có chứng minh) thì đó là tham lam, không cần DP.
:::

:::interview[Dijkstra với PriorityQueue của Java: độ phức tạp, và vì sao cần dòng "bỏ qua bản ghi cũ"?]{level=mid}
**O(E log V). `PriorityQueue` không cập nhật được khoá của phần tử đã có, nên ta đẩy bản ghi mới mỗi khi tìm được đường ngắn hơn, và khi lấy ra một bản ghi có khoảng cách lớn hơn `dist` hiện tại thì bỏ qua.**

Không có dòng đó, kết quả vẫn đúng nhưng mỗi bản ghi cũ lại duyệt hết hàng xóm một lần nữa, tốn thêm thời gian. Gọi `remove(o)` để xoá bản ghi cũ thì O(n) mỗi lần, còn tệ hơn.
:::

### Senior

:::interview[Union-find tối ưu thế nào và độ phức tạp là bao nhiêu?]{level=senior}
**Hai tối ưu: nén đường đi (khi `find`, trỏ các nút thẳng lên gốc) và gộp theo hạng hoặc kích thước (nối cây thấp vào cây cao). Cùng nhau cho O(α(n)) mỗi thao tác, coi như hằng số.**

Chỉ một trong hai cũng đã cho O(log n) mỗi thao tác. Ứng dụng thật: Kruskal tìm cây khung nhỏ nhất, gom nhóm tài khoản trùng nhau theo email hoặc số điện thoại, phát hiện vòng khi thêm cạnh.
:::

:::interview[Topological sort xuất hiện ở đâu trong hệ thống backend?]{level=senior}
**Ở mọi chỗ có "việc này phải chạy sau việc kia": thứ tự build module (Maven reactor), thứ tự khởi tạo bean trong Spring, các DAG trong scheduler như Airflow, thứ tự tạo bảng có khoá ngoại.**

Điều quan trọng khi thiết kế: phát hiện chu trình và báo lỗi rõ ràng (Spring báo vòng phụ thuộc khi khởi động), và tận dụng các đỉnh in-degree 0 cùng lúc để chạy song song.
:::

:::interview[LCS hay edit distance với hai chuỗi dài 100.000 ký tự: bảng m×n có vấn đề gì và xử lý ra sao?]{level=senior}
**Bảng 10¹⁰ ô là không thể về bộ nhớ, và 10¹⁰ phép tính cũng mất cỡ vài chục giây tới vài phút. Chỉ cần độ dài thì giữ hai hàng, bộ nhớ O(n); cần cả lời giải thì dùng chia để trị (Hirschberg).**

Trong thực tế, công cụ `diff` dùng thuật toán Myers, O((m + n)·D) với D là số khác biệt, rất nhanh khi hai file giống nhau nhiều. Cũng có thể chặn trước: chỉ tính trong dải quanh đường chéo khi chỉ quan tâm khoảng cách ≤ k.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| adjacency list | /əˈdʒeɪ.sən.si lɪst/ | danh sách kề | "I'd store the graph as an adjacency list since it's sparse." |
| breadth-first search | /bredθ fɝːst sɝːtʃ/ | tìm kiếm theo chiều rộng | "Breadth-first search gives the shortest path in an unweighted graph." |
| in-degree | /ˈɪn dɪˌɡriː/ | số cạnh đi vào | "Nodes with in-degree zero can start right away." |
| topological order | /ˌtɑː.pəˈlɑː.dʒɪ.kəl ˈɔːr.dɚ/ | thứ tự tô-pô | "If I can't place every node in topological order, there's a cycle." |
| edge weight | /edʒ weɪt/ | trọng số cạnh | "Dijkstra requires non-negative edge weights." |
| stale entry | /steɪl ˈen.tri/ | bản ghi cũ | "I skip stale entries instead of decreasing keys." |
| disjoint set | /dɪsˈdʒɔɪnt set/ | tập rời nhau | "A disjoint set union answers connectivity queries almost in constant time." |
| path compression | /pæθ kəmˈpreʃ.ən/ | nén đường đi | "Path compression flattens the tree during find." |
| overlapping subproblems | /ˌoʊ.vɚˈlæp.ɪŋ ˈsʌbˌprɑː.bləmz/ | bài con lặp lại | "Overlapping subproblems are the signal for dynamic programming." |
| state transition | /steɪt trænˈzɪʃ.ən/ | công thức chuyển trạng thái | "Let me define the state first, then the transition." |
| bottom-up | /ˌbɑː.t̬əm ˈʌp/ | điền bảng từ nhỏ lên | "The bottom-up version avoids deep recursion." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
