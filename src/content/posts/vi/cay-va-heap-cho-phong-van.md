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
### Bốn cách duyệt cây nhị phân
Mỗi nút có tối đa hai con. **DFS** đi sâu từng nhánh nhờ stack, **BFS** đi từng tầng nhờ queue.

| Cách duyệt | Thứ tự | Dùng khi |
| --- | --- | --- |
| Preorder | gốc, trái, phải | sao chép, serialize |
| Inorder | trái, gốc, phải | lấy dãy tăng dần từ BST |
| Postorder | trái, phải, gốc | tính chiều cao, xoá cây |
| Level order | từng tầng | in theo tầng |

### Giải bài cây nhị phân bằng đệ quy
Hàm đệ quy tính kết quả ở hai con rồi gộp ở nút cha, nên chiều cao, đường kính và LCA đều tốn O(n). Cây quá sâu thì dùng vòng lặp với stack riêng.

```mermaid
flowchart TD
  Q{"Đề hỏi gì?"} -->|"Thông tin cả cây"| R["Đệ quy: hỏi hai con, gộp"]
  Q -->|"Theo tầng, gần gốc"| B["BFS với queue"]
  Q -->|"BST, có thứ tự"| I["Inorder hoặc khoảng min-max"]
  Q -->|"K lớn nhất"| H["Heap kích thước K"]
  Q -->|"Median luồng số"| T["Hai heap"]
```

### Kiểm tra BST bằng khoảng giá trị low, high
Trong **BST**, cả cây con trái nhỏ hơn nút cha, cả cây con phải lớn hơn. Hàm kiểm tra phải truyền khoảng `(low, high)` xuống từng nút.

```java
boolean valid(TreeNode n, long low, long high) {
    if (n == null) return true;
    if (n.val <= low || n.val >= high)
        return false;
    return valid(n.left, low, n.val)
        && valid(n.right, n.val, high);
}
```

### Heap và PriorityQueue trong Java
**Heap** là cây nhị phân lưu trong mảng, ở min-heap thì cha không lớn hơn con. Xem số nhỏ nhất tốn O(1), thêm hoặc lấy ra tốn O(log n).

- `new PriorityQueue<>()` mặc định là min-heap
- Muốn max-heap thì truyền `Comparator.reverseOrder()`
- `remove(o)` tốn O(n), nên tránh gọi trong vòng lặp
- Vòng `for` không đi theo thứ tự, phải `poll()` từng cái

### Tìm top-K, trung vị và giá trị gần nhất
Giữ một min-heap K phần tử để lấy K số lớn nhất. Tìm giá trị gần x nhất trong tập hay thay đổi thì dùng `TreeMap`.

| Bài toán | Cách | Chi phí |
| --- | --- | --- |
| Top-K lớn nhất | Min-heap kích thước K | O(n log K) |
| Trung vị của luồng số | Max-heap và min-heap | Mỗi lần thêm O(log n) |
| Gộp K danh sách đã sắp | Heap các phần tử đầu | O(N log K) |
| Giá trị gần x nhất | `floorKey`, `ceilingKey` của `TreeMap` | O(log n) |

### Ghi nhớ
- DFS tốn bộ nhớ O(chiều cao), BFS tốn O(độ rộng).
- Duyệt inorder BST ra dãy tăng, nên tìm được số nhỏ thứ k.
- Hai heap tính trung vị lệch nhau tối đa một phần tử.
- Dữ liệu đã ở database thì dùng `ORDER BY ... LIMIT K`.
### Điểm phỏng vấn
- `PriorityQueue` là min hay max-heap? → Mặc định là min-heap.
- Lấy 100 số lớn nhất trong 10 triệu số? → Dùng min-heap 100 phần tử, tốn O(n log K).
- Tính trung vị khi luồng số không vừa RAM? → Tính gần đúng bằng t-digest hoặc HDRHistogram.
### Lỗi thường gặp
- Đệ quy trên cây lệch 100.000 nút gây `StackOverflowError`.
- Comparator `b - a` bị tràn số, heap xếp sai mà không báo lỗi.
- Hàm kiểm tra BST chỉ so nút cha với con trực tiếp.
::::

Người phỏng vấn đưa bạn một cây nhị phân và hỏi: đường đi dài nhất giữa hai nút bất kỳ có mấy cạnh? Độ dài đó gọi là đường kính của cây. Có quá nhiều cặp nút để thử hết, nhưng đứng ở một nút thì chỉ cần hỏi mỗi con một câu: phía bạn sâu bao nhiêu?

## Tính đường kính cây nhị phân bằng đệ quy

**Mỗi nút hỏi hai con sâu bao nhiêu rồi gộp lại. Mỗi nút được ghé một lần nên tốn O(n).**

```java
int best = 0;                                 // đường kính lớn nhất tìm được

int height(TreeNode n) {
    if (n == null) return 0;
    int l = height(n.left), r = height(n.right);
    best = Math.max(best, l + r);             // đường gãy khúc tại nút này
    return 1 + Math.max(l, r);                // trả lời cho nút cha
}
```

| Biểu thức | Nghĩa |
| --- | --- |
| `l + r` | Độ dài đường đi gãy khúc tại nút này |
| `1 + max(l, r)` | Giá trị trả cho nút cha, vì đi tiếp lên trên chỉ mang theo được một nhánh |

Nhiều người trả nhầm số thứ nhất. Chiều cao, tổ tiên chung gần nhất, cây có cân không đều dùng hàm này với phần gộp khác đi. Gặp đề lạ, hãy nói thành tiếng: "nếu hai con đã trả lời xong thì em làm gì ở nút này".

Đệ quy tốn stack theo chiều cao cây. Cây cân chỉ vài chục tầng, cây lệch 100.000 nút thì gặp `StackOverflowError`. Cách viết bằng vòng lặp có ở [bài đệ quy](https://steelreed.com/posts/bai-tap-de-quy-va-sap-xep/).

## Duyệt cây theo tầng bằng queue và duyệt BST theo thứ tự

**Đề hỏi theo tầng thì dùng queue. Đề cho cây tìm kiếm nhị phân (BST) thì duyệt trái, gốc, phải để ra dãy tăng dần.**

Duyệt theo tầng với một `ArrayDeque`:

1. Đọc `queue.size()` ra một biến trước vòng `for`, đó là số nút của tầng này. Đọc muộn thì số đã đổi vì các nút con được thêm vào.
2. Lấy từng nút ra, đẩy hai con của nó vào cuối.

Trong BST, mọi nút bên trái đều nhỏ hơn, mọi nút bên phải đều lớn hơn, tính cả cháu chắt. Vì vậy "phần tử nhỏ thứ k" chỉ là đếm tới k rồi dừng.

## Tìm K số lớn nhất bằng PriorityQueue

**Giữ K số lớn nhất từ đầu tới giờ trong một min-heap. Số nhỏ nhất nằm ở đầu, đúng là số cần loại.**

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

Đề cho mười triệu số và cần 100 số lớn nhất thì cách này chỉ giữ 100 số trong bộ nhớ, tốn O(n log K). Nó chạy được cả khi các số tới dần từ một luồng, còn sắp xếp hết thì tốn công thừa.

| Cần | Dùng |
| --- | --- |
| Phần tử nhỏ nhất ở đầu | `PriorityQueue` mặc định (min-heap) |
| In đúng thứ tự | `poll()` từng cái, vì `for` cho thứ tự lộn xộn |
| Lịch đặt gần nhất trước 10 giờ | [`TreeMap`](https://steelreed.com/posts/treemap-comparator-va-iterator/) với `floorKey` |
| Phần tử lớn nhất ở đầu | `new PriorityQueue<>(Comparator.reverseOrder())` |

Đừng đảo thứ tự bằng phép trừ như bản hay gặp trên mạng:

```java
PriorityQueue<Integer> max = new PriorityQueue<>((a, b) -> b - a);
max.offer(-2_000_000_000);
max.offer(2_000_000_000);
max.peek();                                   // -2000000000
```

Hai tỉ trừ âm hai tỉ là bốn tỉ, vượt quá `int` và quay về số âm. Heap xếp sai mà không có exception nào. `reverseOrder()` không trừ nên không bị tràn số.

## Bài tập

### Bài 1: Tìm lỗi trong hàm kiểm tra BST `isValidBST`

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

### Bài 2: Lấy top 10 sản phẩm bán chạy từ 50 triệu dòng

Bảng có 50 triệu sự kiện, cần 10 sản phẩm bán chạy nhất hôm nay. AI đưa ba cách: (A) đọc hết lên Java rồi `sort`; (B) đọc hết lên Java, dùng min-heap 10 phần tử; (C) `GROUP BY product_id ORDER BY total DESC LIMIT 10` trong database. Bạn chọn cách nào, và khi nào thì đổi?

::::deep[Lời giải Bài 2]
Chọn (C). Dữ liệu đang ở database thì để database cộng, đừng kéo 50 triệu dòng qua mạng. Có index hợp với điều kiện ngày, hoặc một bảng tổng hợp sẵn theo ngày, thì còn nhanh hơn.

Đổi sang heap khi dữ liệu là một luồng, ví dụ đọc từ Kafka, và chưa nằm trong bảng nào. Lúc đó vẫn phải đếm theo từng sản phẩm bằng một `HashMap` trước, rồi mới đưa các tổng qua heap 10 phần tử. Heap không thay được bước đếm.

(A) không có lúc nào hơn (B) nếu chỉ cần 10 dòng.
::::

### Bài 3: Tính trung vị của một luồng số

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
