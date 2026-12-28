---
title: "Luyện phỏng vấn: cây nhị phân, BST và heap trong Java"
description: "Đi qua một đề về cây và một đề về heap như đang ngồi trong buổi phỏng vấn: hỏi hai con rồi gộp lại, duyệt theo tầng, giữ top 100 trong mười triệu số, và cái comparator b - a sai mà không báo lỗi."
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
Phần lớn đề về cây giải được bằng cách hỏi hai con trước rồi gộp ở nút cha, còn đề nào nhắc tới tầng thì dùng queue. Đề hỏi K phần tử lớn nhất thì giữ một min-heap đúng K phần tử. Hai chỗ hay mất điểm là cây lệch làm tràn stack và comparator viết bằng phép trừ.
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

Người phỏng vấn đưa bạn một cây nhị phân và hỏi: đường đi dài nhất giữa hai nút bất kỳ có mấy cạnh? Tên gọi của nó là đường kính của cây. Bạn nhìn cây, thấy có quá nhiều cặp nút, và bắt đầu nghĩ tới chuyện thử hết.

Thử đứng ở một nút duy nhất. Đường dài nhất đi qua nút này phải xuống sâu hết cỡ ở bên trái, rồi xuống sâu hết cỡ ở bên phải. Vậy nó chỉ cần hỏi mỗi con một câu: phía bạn sâu bao nhiêu?

## Hỏi hai con rồi gộp lại

```java
int best = 0;                                 // đường kính lớn nhất tìm được

int height(TreeNode n) {
    if (n == null) return 0;
    int l = height(n.left), r = height(n.right);
    best = Math.max(best, l + r);             // đường gãy khúc tại nút này
    return 1 + Math.max(l, r);                // trả lời cho nút cha
}
```

Để ý có hai con số khác nhau. `l + r` là câu trả lời nếu đường đi gãy khúc ở đây. `1 + max(l, r)` là thứ nút cha cần, vì đi tiếp lên trên thì chỉ mang theo được một nhánh. Nhiều người trả nhầm số thứ nhất và loay hoay cả buổi.

Mỗi nút được ghé một lần, nên O(n). Chiều cao, tổ tiên chung gần nhất, cây có cân không, đều là hàm này với phần gộp khác đi. Vì vậy khi gặp đề lạ, cứ nói thành tiếng: "nếu hai con đã trả lời xong thì em làm gì ở nút này". Người phỏng vấn nghe được bạn đang nghĩ gì, và thường câu đó cũng chính là lời giải.

Nói xong độ phức tạp thì nhắc thêm một ý về stack. Đệ quy tốn stack theo chiều cao cây, cây cân thì chỉ vài chục tầng, còn cây lệch 100.000 nút là `StackOverflowError`. Cách viết bằng vòng lặp có ở [bài đệ quy](https://steelreed.com/posts/bai-tap-de-quy-va-sap-xep/).

## Khi đề nhắc tới tầng

"In cây theo từng tầng", "nút lá gần gốc nhất": hỏi hai con không còn tiện nữa, vì các nút cùng tầng nằm ở những nhánh khác nhau. Dùng một `ArrayDeque` làm hàng đợi, lấy một nút ra thì đẩy hai con của nó vào cuối. Chỗ hay sai là quên đọc `queue.size()` ra một biến trước vòng `for`. Con số đó cho biết tầng này có mấy nút, để lâu nó đổi vì các con đã chen vào.

Còn khi đề nói đây là cây tìm kiếm nhị phân (BST), hãy nhớ mọi nút bên trái đều nhỏ hơn, mọi nút bên phải đều lớn hơn, tính cả cháu chắt. Duyệt trái, gốc, phải sẽ ra dãy tăng dần, nên "phần tử nhỏ thứ k" chỉ là đếm tới k rồi dừng.

## Một trăm số lớn nhất trong mười triệu

Sắp cả mười triệu số rồi lấy 100 số đầu thì đúng, nhưng phí. Bạn chỉ cần giữ 100 ứng viên tốt nhất từ đầu tới giờ. Có số mới thì so với ứng viên yếu nhất, thắng thì thế chỗ.

Việc "cho xem phần tử yếu nhất" là việc của heap, trong Java là `PriorityQueue`. Mặc định nó để số nhỏ nhất ở đầu (min-heap), vừa khéo là số cần loại:

```java
static int kthLargest(int[] nums, int k) {                       // [3,2,1,5,6,4], k=2 -> 5
    PriorityQueue<Integer> heap = new PriorityQueue<>();         // min-heap
    for (int x : nums) {
        heap.offer(x);
        if (heap.size() > k) heap.poll();                        // vứt số nhỏ nhất
    }
    return heap.peek();
}
```

Tìm số lớn mà dùng min-heap nghe hơi ngược, nên người phỏng vấn hay hỏi lại chỗ này. Chi phí là O(n log K), bộ nhớ chỉ giữ K số, và chạy được cả khi các số tới dần từ một luồng chứ chưa có đủ.

Heap chỉ biết phần tử ở đầu. In nó ra bằng `for` sẽ thấy thứ tự lộn xộn, muốn đúng thứ tự phải `poll()` từng cái. Đề hỏi "lịch đặt gần nhất trước 10 giờ" thì heap không giúp được, lúc đó dùng [`TreeMap`](https://steelreed.com/posts/treemap-comparator-va-iterator/) với `floorKey`.

Cần số lớn nhất ở đầu thì đảo comparator. Trên mạng rất hay có bản này, và nó chạy đúng cho tới ngày gặp số âm lớn:

```java
PriorityQueue<Integer> max = new PriorityQueue<>((a, b) -> b - a);
max.offer(-2_000_000_000);
max.offer(2_000_000_000);
max.peek();                                   // -2000000000
```

Hai tỉ trừ âm hai tỉ là bốn tỉ, vượt quá `int` và quay về số âm. Heap tưởng số âm kia lớn hơn. Không có exception nào, chỉ có kết quả sai. Viết `new PriorityQueue<>(Comparator.reverseOrder())` là xong, dài hơn vài chữ mà không phải nghĩ.

## Bài tập

### Bài 1: Duyệt `isValidBST`

AI viết hàm kiểm tra một cây có phải BST không, ghi "O(n), đã test 3 cây mẫu". Tìm một cây làm hàm trả lời sai, rồi sửa.

```java
static boolean isValidBST(TreeNode n) {
    if (n == null) return true;
    if (n.left != null && n.left.val >= n.val) return false;
    if (n.right != null && n.right.val <= n.val) return false;
    return isValidBST(n.left) && isValidBST(n.right);
}
```

::::deep[Lời giải Bài 1]
Lấy gốc `5`, con trái `4`, con phải `6`, và `6` có con trái là `3`. Cặp cha con nào cũng đúng, nhưng `3` lại nằm trong nhánh phải của `5`. Hàm trả `true`, đáp án là `false`.

So với cha thôi thì chưa đủ, mỗi nút phải nằm trong khoảng mà tất cả các nút phía trên cho phép. Truyền khoảng đó xuống:

```java
static boolean isValidBST(TreeNode n, long low, long high) {  // gọi với Long.MIN_VALUE, Long.MAX_VALUE
    if (n == null) return true;
    if (n.val <= low || n.val >= high) return false;            // long: xử đúng Integer.MIN_VALUE
    return isValidBST(n.left, low, n.val) && isValidBST(n.right, n.val, high);
}
```

Cách khác là duyệt trái, gốc, phải rồi kiểm dãy có tăng nghiêm ngặt không.
::::

### Bài 2: Mười sản phẩm bán chạy

Bảng có 50 triệu sự kiện, cần 10 sản phẩm bán chạy nhất hôm nay. AI đưa ba cách: (A) đọc hết lên Java rồi `sort`; (B) đọc hết lên Java, dùng min-heap 10 phần tử; (C) `GROUP BY product_id ORDER BY total DESC LIMIT 10` trong database. Bạn chọn cách nào, và khi nào thì đổi?

::::deep[Lời giải Bài 2]
Chọn (C). Dữ liệu đang ở database thì để database cộng, đừng kéo 50 triệu dòng qua mạng. Có index hợp với điều kiện ngày, hoặc một bảng tổng hợp sẵn theo ngày, thì còn nhanh hơn.

Đổi sang heap khi dữ liệu là một luồng, ví dụ đọc từ Kafka, và chưa nằm trong bảng nào. Lúc đó vẫn phải đếm theo từng sản phẩm bằng một `HashMap` trước, rồi mới đưa các tổng qua heap 10 phần tử. Heap không thay được bước đếm.

(A) không có lúc nào hơn (B) nếu chỉ cần 10 dòng.
::::

### Bài 3: Trung vị của một luồng số

Thiết kế class có `addNum(int)` và `findMedian()`, được gọi xen kẽ hàng triệu lần. Nói ý tưởng và độ phức tạp trước khi viết code hay nhờ AI.

::::deep[Lời giải Bài 3]
Chia các số thành hai nửa. Nửa nhỏ để trong max-heap `low`, nửa lớn để trong min-heap `high`, `low` được nhiều hơn tối đa một số. Trung vị nằm ngay ở đầu hai heap, nên `findMedian` là O(1), còn `addNum` là O(log n).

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

Chữ `(long)` giữ cho phép cộng hai số lớn khỏi tràn. Để kiểm, cho 10.000 số ngẫu nhiên chạy qua, sau mỗi số lại so với cách sắp cả danh sách rồi lấy phần tử giữa.
::::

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
