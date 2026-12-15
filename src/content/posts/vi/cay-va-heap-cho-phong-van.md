---
title: "Luyện phỏng vấn: cây nhị phân, BST và heap trong Java"
description: "Khuôn giải các bài phỏng vấn về cây và heap: hỏi hai con rồi gộp, BFS theo tầng, kiểm tra BST bằng khoảng min-max, top-K bằng min-heap, median bằng hai heap, TreeMap cho khoảng gần nhất; kèm bẫy tràn stack và comparator tràn số."
date: 2026-11-18
area: dsa
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [binary-tree, bst, heap, priority-queue, top-k, treemap]
---

> Cụm bài **Luyện phỏng vấn thuật toán**: **1. Cây và heap** · [2. Đồ thị và quy hoạch động](/posts/do-thi-va-quy-hoach-dong)

:::summary
```mermaid
flowchart TD
  Q{"Đề hỏi gì?"} -->|"thông tin cả cây"| R["Đệ quy: hỏi hai con, gộp"]
  Q -->|"theo tầng, gần gốc nhất"| B["BFS với queue"]
  Q -->|"có thứ tự, BST"| I["Inorder hoặc khoảng min-max"]
  Q -->|"K lớn nhất, median"| H["Heap"]
  Q -->|"khoảng gần nhất"| M["TreeMap floor, ceiling"]
```

- Bài cây: đệ quy "hỏi hai con rồi gộp" (chiều cao, đường kính, LCA), O(n); "theo tầng" thì BFS.
- BST: inorder ra dãy tăng; kiểm tra phải truyền **khoảng (min, max)** xuống, không chỉ so với con.
- `PriorityQueue` mặc định là **min-heap**; top-K lớn nhất dùng min-heap kích thước K, O(n log K).
- Median của luồng số: hai heap lệch nhau tối đa 1 phần tử.
- Đệ quy trên cây lệch tràn stack; comparator `b - a` tràn số.

**Đọc tiếp nếu:** bạn sắp phỏng vấn thuật toán, hoặc duyệt code AI viết có cây hay `PriorityQueue`.
:::

::::sheet
### Duyệt cây nhị phân
Mỗi nút có tối đa hai con. **DFS** đi sâu bằng stack (hoặc call stack), **BFS** đi từng tầng bằng queue.

| Cách duyệt | Thứ tự | Dùng khi |
| --- | --- | --- |
| Preorder | gốc, trái, phải | sao chép, serialize |
| Inorder | trái, gốc, phải | BST ra dãy tăng |
| Postorder | trái, phải, gốc | chiều cao, xoá cây |
| Level order | từng tầng | in theo tầng, gần gốc nhất |

### Khuôn hỏi hai con rồi gộp
Hầu hết bài cây là đệ quy **hỏi hai con rồi gộp**: chiều cao, đường kính, LCA đều O(n). Cây lệch sâu n thì dùng stack tường minh.

```mermaid
flowchart TD
  Q{"Đề hỏi gì?"} -->|"Thông tin cả cây"| R["Đệ quy: hỏi hai con, gộp"]
  Q -->|"Theo tầng, gần gốc"| B["BFS với queue"]
  Q -->|"BST, có thứ tự"| I["Inorder hoặc khoảng min-max"]
  Q -->|"K lớn nhất"| H["Heap kích thước K"]
  Q -->|"Median luồng số"| T["Hai heap"]
```

### Kiểm tra BST bằng khoảng
**BST**: mọi nút trái nhỏ hơn, mọi nút phải lớn hơn **cả cây con**. Truyền khoảng `(low, high)` xuống, không chỉ so với con trực tiếp.

```java
boolean valid(TreeNode n, long low, long high) {
    if (n == null) return true;
    if (n.val <= low || n.val >= high)
        return false;
    return valid(n.left, low, n.val)
        && valid(n.right, n.val, high);
}
```

### Heap và PriorityQueue
**Heap** là cây gần đầy đủ lưu trong mảng, cha luôn nhỏ hơn con (min-heap). Xem nhỏ nhất O(1), thêm hoặc lấy O(log n).

- `new PriorityQueue<>()` mặc định là **min-heap**
- Max-heap: `Comparator.reverseOrder()`
- `remove(o)` bất kỳ là O(n): tránh trong vòng lặp
- Duyệt bằng `for` không ra thứ tự; phải `poll()` lần lượt

### Top-K, median, TreeMap
Giữ **min-heap kích thước K** để lấy K số lớn nhất: gốc là số cần vứt đi. Cần "gần x nhất" trên tập đang đổi thì dùng `TreeMap`.

| Bài toán | Cách | Chi phí |
| --- | --- | --- |
| Top-K lớn nhất | Min-heap kích thước K | O(n log K) |
| Median luồng số | Max-heap + min-heap | Thêm O(log n) |
| Gộp K danh sách | Heap các đầu danh sách | O(N log k) |
| Lân cận ≤ x, ≥ x | `TreeMap` floor, ceiling | O(log n) |

### Ghi nhớ
- DFS tốn O(chiều cao), BFS tốn O(độ rộng).
- Inorder của BST ra dãy tăng: dùng tìm phần tử nhỏ thứ k.
- Hai heap của median lệch nhau tối đa một phần tử.
- Dữ liệu ở DB: để `ORDER BY ... LIMIT K` có index làm.
### Điểm phỏng vấn
- `PriorityQueue` là min hay max-heap? → Min-heap; max-heap truyền `reverseOrder()`.
- 100 số lớn nhất trong 10 triệu? → Min-heap kích thước 100, O(n log K).
- Median luồng quá lớn cho RAM? → Đếm bucket hoặc t-digest, HDRHistogram.
### Lỗi thường gặp
- Đệ quy trên cây lệch 100.000 nút: `StackOverflowError`.
- Comparator viết `b - a`: tràn số, heap xếp nhầm không báo lỗi.
- Kiểm tra BST chỉ so cha với con trực tiếp.
::::

## 1. Vấn đề

Ứng viên viết `isValidBST` so mỗi nút với hai con, qua 3 test mẫu, rồi trượt test thứ 4. Code AI viết `new PriorityQueue<>((a, b) -> b - a)` chạy đúng hàng tháng, rồi xếp sai khi có số âm lớn. Cả hai lỗi không ném exception.

## 2. Ý chính

Phần lớn bài cây giải bằng một khuôn: **hỏi hai con, gộp kết quả ở nút hiện tại**, O(n). **BST** (cây tìm kiếm nhị phân): mọi nút trong cây con trái nhỏ hơn, cây con phải lớn hơn, nên inorder ra dãy tăng. **Heap** là cây gần đầy đủ lưu trong mảng, gốc luôn nhỏ nhất (min-heap): xem gốc O(1), thêm hoặc lấy O(log n).

| Đề nói | Khuôn | Độ phức tạp |
| --- | --- | --- |
| chiều cao, đường kính, LCA | đệ quy postorder (hai con trước, gốc sau) | O(n) thời gian, O(h) stack |
| theo tầng, khoảng cách tới gốc | BFS, đọc `queue.size()` trước vòng for | O(n) |
| kiểm tra BST, nhỏ thứ k | inorder hoặc khoảng `(low, high)` | O(n), dừng sớm được |
| K lớn nhất, K phổ biến nhất | min-heap kích thước K | O(n log K) |
| gộp K danh sách đã sắp | heap giữ đầu mỗi danh sách | O(N log K) |
| median luồng số | max-heap nửa nhỏ + min-heap nửa lớn | O(log n) mỗi số |

| Cấu trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `PriorityQueue` | chỉ cần nhỏ nhất (hoặc lớn nhất) liên tục | cần xoá phần tử bất kỳ: `remove(o)` là O(n) |
| `TreeMap`/`TreeSet` | "gần x nhất", lịch đặt phòng không chồng giờ | chỉ cần phần tử nhỏ nhất |
| Sort toàn bộ | cần đủ thứ tự | K nhỏ hơn n nhiều, hoặc dữ liệu là luồng |

## 3. Trong Java

```java
static boolean isValidBST(TreeNode n, long low, long high) {  // gọi với Long.MIN_VALUE, Long.MAX_VALUE
    if (n == null) return true;
    if (n.val <= low || n.val >= high) return false;            // long: xử đúng Integer.MIN_VALUE
    return isValidBST(n.left, low, n.val) && isValidBST(n.right, n.val, high);
}

static int kthLargest(int[] nums, int k) {                       // [3,2,1,5,6,4], k=2 -> 5
    PriorityQueue<Integer> heap = new PriorityQueue<>();         // min-heap
    for (int x : nums) {
        heap.offer(x);
        if (heap.size() > k) heap.poll();                        // vứt số nhỏ nhất
    }
    return heap.peek();
}

PriorityQueue<Integer> max = new PriorityQueue<>(Comparator.reverseOrder());  // không viết b - a
```

Duyệt `PriorityQueue` bằng for-each hay `toString()` không ra thứ tự đã sắp; chỉ `poll()` lần lượt mới đúng. Ngôn ngữ khác: Python `heapq` chỉ có min-heap (đảo dấu để có max-heap); Go có `container/heap`.

## 4. Làm việc với AI

**Giao cho AI:** sinh cây ngẫu nhiên và cây lệch 100.000 nút để test, viết bản lặp bằng `ArrayDeque` từ bản đệ quy, so kết quả với bản brute force.

**Tự kiểm trong code AI viết:**

- [ ] Kiểm tra BST truyền khoảng xuống, cận kiểu `long`.
- [ ] Comparator dùng `Integer.compare` hoặc `Comparator.reverseOrder()`, không dùng phép trừ.
- [ ] Cây do người dùng tạo (comment lồng, danh mục) có bản lặp hoặc giới hạn độ sâu.
- [ ] Có test cây rỗng, một nút, cây lệch, giá trị `Integer.MIN_VALUE`/`MAX_VALUE`.

## 5. Bài tập

### Bài 1: Duyệt `isValidBST`

AI ghi "O(n), đã test 3 cây mẫu". Tìm cây làm hàm sai, sửa.

```java
static boolean isValidBST(TreeNode n) {
    if (n == null) return true;
    if (n.left != null && n.left.val >= n.val) return false;
    if (n.right != null && n.right.val <= n.val) return false;
    return isValidBST(n.left) && isValidBST(n.right);
}
```

::::deep[Lời giải Bài 1]
Cây: gốc `5`, trái `4`, phải `6`, và `6` có con trái `3`. Cặp cha con nào cũng đúng, nhưng `3` nằm trong cây con **phải** của `5`. Hàm trả `true`, đáp án `false`.

Sửa: truyền khoảng `(low, high)` như mục 3. Cách khác: duyệt inorder, kiểm dãy tăng nghiêm ngặt.
::::

### Bài 2: Chọn cách lấy top 10

Bảng 50 triệu sự kiện, cần 10 sản phẩm bán chạy nhất hôm nay. AI đưa ba phương án: (A) đọc hết lên Java rồi `sort`; (B) đọc hết lên Java, min-heap kích thước 10; (C) `GROUP BY product_id ORDER BY total DESC LIMIT 10` ở database. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
- Chọn **(C)**: dữ liệu ở database thì để database tổng hợp, không kéo 50 triệu dòng qua mạng. Có index phù hợp hoặc bảng tổng hợp sẵn theo ngày thì càng nhanh.
- (B) tốt hơn (A) khi dữ liệu đã ở ứng dụng: O(n log 10) thời gian, O(10) bộ nhớ, so với O(n log n) và giữ cả mảng.
- Đổi sang (B) khi dữ liệu là **luồng** (Kafka, log) không nằm trong database: mỗi sự kiện chỉ chạm heap một lần.
::::

### Bài 3: Median của luồng số

Thiết kế class có `addNum(int)` và `findMedian()`, gọi xen kẽ hàng triệu lần. Nêu ý tưởng và độ phức tạp trước khi nhờ AI viết code.

::::deep[Lời giải Bài 3]
Nửa nhỏ trong **max-heap** `low`, nửa lớn trong **min-heap** `high`; `low` hơn `high` tối đa một phần tử. `addNum` O(log n), `findMedian` O(1).

```java
PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder());
PriorityQueue<Integer> high = new PriorityQueue<>();

void addNum(int x) {
    low.offer(x);
    high.offer(low.poll());                    // số lớn nhất nửa nhỏ sang nửa lớn
    if (high.size() > low.size()) low.offer(high.poll());
}
double findMedian() {
    return low.size() > high.size() ? low.peek() : (low.peek() + (long) high.peek()) / 2.0;
}
```

Kiểm chứng: so với bản sort lại sau mỗi số trên 10.000 số ngẫu nhiên. `(long)` tránh tràn khi cộng hai số lớn.
::::

## Tóm tắt

- Bài cây: hỏi hai con rồi gộp, O(n); theo tầng thì BFS.
- Kiểm tra BST: truyền khoảng `(low, high)` kiểu `long`.
- Top-K lớn nhất: min-heap kích thước K.
- Median luồng số: hai heap lệch nhau tối đa một phần tử.
- Comparator không dùng phép trừ; cây lệch dùng bản lặp.

Đọc thêm: [Đồ thị và quy hoạch động](/posts/do-thi-va-quy-hoach-dong).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| traversal | /trəˈvɝː.səl/ | phép duyệt | "An inorder traversal of a BST gives the keys in sorted order." |
| level order | /ˈlev.əl ˈɔːr.dɚ/ | duyệt theo tầng | "I'd use a queue for a level order traversal." |
| skewed tree | /skjuːd triː/ | cây lệch | "On a skewed tree the recursion can overflow the stack." |
| binary search tree | /ˈbaɪ.nɚ.i sɝːtʃ triː/ | cây tìm kiếm nhị phân | "A binary search tree gives logarithmic lookups only when it's balanced." |
| lowest common ancestor | /ˈloʊ.ɪst ˈkɑː.mən ˈæn.ses.tɚ/ | tổ tiên chung gần nhất | "The lowest common ancestor is where the two paths split." |
| heap | /hiːp/ | đống, cây heap | "A heap gives me the minimum in constant time." |
| priority queue | /praɪˈɔːr.ə.ti kjuː/ | hàng đợi ưu tiên | "Java's priority queue is a min-heap by default." |
| top-K | /tɑːp keɪ/ | K phần tử đầu | "For top-K I keep a min-heap of size K." |
| red-black tree | /red blæk triː/ | cây đỏ đen | "TreeMap is a red-black tree, so every operation is O(log n)." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
