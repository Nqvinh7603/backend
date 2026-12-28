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

Người phỏng vấn đưa bạn một cây nhị phân và hỏi: đường đi dài nhất giữa hai nút bất kỳ có mấy cạnh? Tên gọi của nó là đường kính của cây. Bạn nhìn cây, thấy có quá nhiều cặp nút, và bắt đầu nghĩ tới chuyện thử hết.

Thử đứng ở một nút duy nhất. Đường dài nhất đi qua nút này phải xuống sâu hết cỡ ở bên trái, rồi xuống sâu hết cỡ ở bên phải. Vậy nó chỉ cần hỏi mỗi con một câu: phía bạn sâu bao nhiêu?

## Tính đường kính cây nhị phân bằng đệ quy

```java
int best = 0;                                 // đường kính lớn nhất tìm được

int height(TreeNode n) {
    if (n == null) return 0;
    int l = height(n.left), r = height(n.right);
    best = Math.max(best, l + r);             // đường gãy khúc tại nút này
    return 1 + Math.max(l, r);                // trả lời cho nút cha
}
```

Để ý có hai con số khác nhau. `l + r` là câu trả lời nếu đường đi gãy khúc ở đây. `1 + max(l, r)` là thứ nút cha cần, vì đi tiếp lên trên thì chỉ mang theo được một nhánh. Nhiều người trả nhầm số thứ nhất rồi mất cả buổi tìm lỗi.

Mỗi nút được ghé một lần, nên O(n). Chiều cao, tổ tiên chung gần nhất, cây có cân không, đều là hàm này với phần gộp khác đi. Vì vậy khi gặp đề lạ, cứ nói thành tiếng: "nếu hai con đã trả lời xong thì em làm gì ở nút này". Người phỏng vấn nghe được bạn đang nghĩ gì, và thường câu đó cũng chính là lời giải.

Nói xong độ phức tạp thì nhắc thêm một ý về stack. Đệ quy tốn stack theo chiều cao cây, cây cân thì chỉ vài chục tầng, còn cây lệch 100.000 nút là `StackOverflowError`. Cách viết bằng vòng lặp có ở [bài đệ quy](https://steelreed.com/posts/bai-tap-de-quy-va-sap-xep/).

## Duyệt cây theo tầng bằng queue và duyệt BST theo thứ tự

Với đề như "in cây theo từng tầng" hay "tìm nút lá gần gốc nhất", cách hỏi hai con không còn tiện nữa, vì các nút cùng tầng nằm ở những nhánh khác nhau. Dùng một `ArrayDeque` làm hàng đợi, lấy một nút ra thì đẩy hai con của nó vào cuối. Chỗ hay sai là quên đọc `queue.size()` ra một biến trước vòng `for`. Con số đó cho biết tầng này có mấy nút. Đọc muộn thì nó đã đổi, vì các nút con được thêm vào queue.

Còn khi đề nói đây là cây tìm kiếm nhị phân (BST), hãy nhớ mọi nút bên trái đều nhỏ hơn, mọi nút bên phải đều lớn hơn, tính cả cháu chắt. Duyệt trái, gốc, phải sẽ ra dãy tăng dần, nên "phần tử nhỏ thứ k" chỉ là đếm tới k rồi dừng.

## Tìm K số lớn nhất bằng PriorityQueue

Đề cho mười triệu số và cần 100 số lớn nhất. Sắp xếp hết rồi lấy 100 số đầu thì đúng, nhưng tốn công thừa. Bạn chỉ cần giữ 100 số lớn nhất từ đầu tới giờ. Có số mới thì so với số nhỏ nhất trong nhóm đó, lớn hơn thì thay vào.

Heap cho xem ngay phần tử nhỏ nhất, trong Java là `PriorityQueue`. Mặc định nó để số nhỏ nhất ở đầu (min-heap), đúng là số cần loại:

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

Hai tỉ trừ âm hai tỉ là bốn tỉ, vượt quá `int` và quay về số âm. Vì vậy heap xếp số âm hai tỉ lên trước. Không có exception nào, chỉ có kết quả sai. Hãy viết `new PriorityQueue<>(Comparator.reverseOrder())`, cách này không trừ nên không bị tràn số.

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
