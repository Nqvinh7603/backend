---
title: "Cấu trúc dữ liệu tuyến tính: Array, Linked List, Stack và Queue"
description: "Mảng, danh sách liên kết, stack và queue: chúng nằm trong bộ nhớ ra sao, mỗi thao tác tốn bao nhiêu, khi nào chọn cái nào và các lỗi hay gặp khi tự cài đặt."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [array, linked-list, stack, queue, cache-locality]
---

> Cụm bài **Cấu trúc dữ liệu**: **1. Array, Linked List, Stack, Queue** · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

Chương trình nào cũng phải giữ dữ liệu ở đâu đó trong bộ nhớ. Cách mình **sắp xếp** dữ liệu quyết định thao tác nào nhanh, thao tác nào chậm: lấy phần tử thứ 1000, chèn vào đầu, tìm theo key, lấy phần tử mới nhất... Cấu trúc dữ liệu (data structure) là một cách tổ chức dữ liệu **kèm theo** các thao tác trên nó (thêm, sửa, xoá, tìm kiếm). Chọn sai cấu trúc thì code vẫn chạy đúng, nhưng có thể chậm hơn hàng trăm lần khi dữ liệu lớn.

Đây là phần 1 của cụm bài cấu trúc dữ liệu, đi qua bốn cấu trúc tuyến tính cơ bản ở mức khái niệm: **array, linked list, stack, queue**. Không cần đọc gì trước; nếu chưa quen ký hiệu O(1), O(n) thì lướt qua [Big-O](/posts/thuat-toan-co-ban) trước. Phần 2 và 3 chuyển sang API của Java Collections Framework (List, Set, Map rồi tới TreeMap, Comparator, Iterator), phần 4 mở JDK ra xem `ArrayList`, `ArrayDeque`, `HashMap` thực sự hoạt động thế nào.

## 1. Array (mảng)

Ví dụ đơn giản: cần tính tổng 10 số. Khai báo 10 biến `a0`, `a1`, ... thì không ổn. Mảng giải quyết việc này: một dãy phần tử **cùng kiểu**, **có thứ tự**, nằm ở các ô nhớ **liền kề nhau**.

Vì liền kề, địa chỉ phần tử thứ `i` tính được ngay: `base + i * elementSize`. Đó là lý do truy cập theo index là O(1).

```java
int[] scores = new int[10];          // 10 phần tử, mặc định = 0
for (int i = 0; i < scores.length; i++) {
    scores[i] = i * 10;
}
int sum = 0;
for (int s : scores) sum += s;
```

### 1.1. Mảng tĩnh và mảng động

| | Mảng tĩnh (static array) | Mảng động (dynamic array) |
| --- | --- | --- |
| Kích thước | Cố định sau khi tạo | Tự tăng khi đầy |
| Ví dụ Java | `int[]`, `String[]` | `ArrayList<E>` |
| Cách hoạt động | Một khối nhớ liền kề | Bọc một mảng tĩnh, khi đầy thì tạo mảng lớn hơn và copy sang |

:::pitfall[Mảng trong Java luôn nằm trên heap, không phải stack]{level=junior}
Slide nói mảng tĩnh "được cấp phát lúc biên dịch" và "nằm trên stack". Điều này đúng với mảng cục bộ trong C/C++, **không đúng với Java**. Trong Java, mọi mảng đều là object, được tạo lúc chạy (runtime) bằng `new` và nằm trên **heap**. Thứ nằm trên stack chỉ là biến tham chiếu `scores`. Kích thước có thể là một biến (`new int[n]`), chỉ là sau khi tạo thì không đổi được. (JIT có thể tối ưu bằng escape analysis, nhưng đó là chi tiết của JVM, không phải ngữ nghĩa của ngôn ngữ.) Cú pháp đúng là `int[] nums = new int[10];`, không phải `int nums = new int[10]`.
:::

## 2. Linked List (danh sách liên kết)

Mảng có hai điểm yếu:

1. Cần một khối nhớ **liền kề** đủ lớn. Với dữ liệu rất lớn, việc này có thể khó.
2. Chèn/xoá ở giữa phải **dịch** cả đoạn phía sau.

Linked list giải quyết bằng cách để mỗi phần tử là một **node** riêng, node nằm ở đâu trong bộ nhớ cũng được. Mỗi node có hai phần: dữ liệu (`data`) và tham chiếu (`next`) tới node kế tiếp. Danh sách giữ `head` (node đầu), thường giữ thêm `tail` (node cuối) và `size`.

```mermaid
flowchart LR
  H([head]) --> A
  A["data: 10 | next"] --> B["data: 20 | next"]
  B --> C["data: 30 | next"]
  C --> N((null))
  T([tail]) --> C
```

### 2.1. Singly và doubly linked list

- **Singly linked list**: mỗi node chỉ trỏ tới node **sau**. Chỉ duyệt được một chiều, từ đầu về cuối.
- **Doubly linked list**: mỗi node trỏ tới cả node **trước** (`prev`) và node **sau** (`next`). Duyệt được hai chiều, xoá một node đã biết trong O(1), đổi lại tốn thêm một tham chiếu mỗi node.
- Biến thể khác: **circular linked list** (node cuối trỏ về node đầu), hữu ích cho round-robin.
- **Circular doubly linked list**: kết hợp cả hai. `next` của node cuối trỏ về node đầu, `prev` của node đầu trỏ về node cuối, nên đi vòng được theo cả hai chiều và từ bất kỳ node nào cũng tới được mọi node. Dùng cho playlist (bài kế/bài trước, hết thì quay vòng), lập lịch round-robin, và cài LRU cache với **một** sentinel duy nhất: `sentinel.next` là phần tử mới nhất, `sentinel.prev` là phần tử cũ nhất cần loại.

`java.util.LinkedList` là **doubly linked list**.

### 2.2. Các thao tác cơ bản

- **get(index)**: phải đi từ `head` qua từng node, O(n).
- **insert(index, value)**: tìm node đứng trước vị trí đó (O(n)), rồi nối lại hai con trỏ (O(1)). Chèn vào đầu là O(1); chèn vào cuối là O(1) nếu có `tail`.
- **delete(index)**: tìm node đứng trước, cho nó trỏ "nhảy qua" node bị xoá. Xoá đầu O(1). Xoá cuối trên singly list vẫn O(n) vì phải tìm node áp chót, kể cả khi có `tail`.

```mermaid
flowchart LR
  subgraph "Chèn X vào giữa A và B"
    A1[A] -. "next cũ" .-> B1[B]
    A1 -- "1. A.next = X" --> X1[X]
    X1 -- "2. X.next = B" --> B1
  end
```

Thứ tự gán quan trọng: phải lưu `A.next` (tức B) **trước** khi ghi đè nó, nếu không sẽ mất phần còn lại của danh sách.

### 2.3. So sánh Array và Linked List

:::tradeoff[Array/ArrayList hay Linked List]{level=junior}
| Tiêu chí | Array / ArrayList | Linked List |
| --- | --- | --- |
| Bộ nhớ | Liền kề; mảng thô có kích thước cố định | Rời rạc, co giãn theo từng node |
| Truy cập theo index | O(1), tính thẳng địa chỉ | O(n), phải duyệt |
| Chèn/xoá ở giữa | O(n), phải dịch phần tử | O(1) **nếu đã có node**, nhưng tìm node mất O(n) |
| Chèn/xoá ở đầu | O(n) | O(1) |
| Thêm vào cuối | O(1) amortized | O(1) nếu có `tail` |
| Cache | Rất thân thiện với CPU cache | Kém, mỗi node có thể nằm một nơi |
| Overhead / phần tử | 1 tham chiếu (4 byte với compressed oops) | 1 object node: header + 2–3 tham chiếu (~24 byte) |
| Hợp với | Đọc nhiều, truy cập ngẫu nhiên, biết trước kích thước | Thêm/xoá nhiều ở hai đầu, kích thước không biết trước |
:::

:::til[Cache locality khiến ArrayList thường nhanh hơn LinkedList, kể cả khi chèn giữa]{level=mid}
**Tại sao cache lại quan trọng đến vậy?** CPU không đọc RAM từng byte mà đọc từng **cache line** (thường 64 byte). Duyệt một `int[]` thì một lần đọc mang về 16 phần tử, và bộ prefetcher đoán trước được địa chỉ tiếp theo. Duyệt linked list thì mỗi bước là một lần nhảy con trỏ tới chỗ khác (pointer chasing), dễ cache miss; một lần miss xuống RAM tốn khoảng 100 ns, gấp hàng trăm lần một phép cộng. Vì vậy trong thực tế, kể cả việc chèn ở giữa, `ArrayList` thường **vẫn nhanh hơn** `LinkedList` với kích thước vừa phải: `System.arraycopy` dịch một khối nhớ liền kề cực nhanh, còn `LinkedList` mất phần lớn thời gian để *đi tới* vị trí cần chèn.

Quy tắc thực tế: mặc định dùng `ArrayList`. Cần hàng đợi/stack thì dùng `ArrayDeque`. `LinkedList` hiếm khi là lựa chọn tốt nhất.
:::

### 2.4. Sentinel node và các thao tác trên doubly linked list

Khi tự cài linked list, phần lớn bug nằm ở các **trường hợp biên**: danh sách rỗng, chèn vào đầu, xoá phần tử cuối... mỗi chỗ một câu `if (head == null)`. Cách gọn hơn là dùng **sentinel node** (còn gọi là dummy node): một node giả **không chứa dữ liệu thật** và **luôn tồn tại**, kể cả khi danh sách rỗng. Với hai sentinel `head` và `tail`, mọi phần tử thật luôn nằm **giữa** chúng, nên node nào cũng có `prev` và `next` khác `null`. Mọi thao tác chèn/xoá dùng cùng một đoạn code, không còn nhánh đặc biệt.

Ví dụ trong slide: danh sách có hai phần tử 2 (index 0) và 3 (index 1), hai đầu là hai sentinel giá trị 0 (giá trị gì cũng được, không ai đọc nó).

```mermaid
flowchart LR
  H["head (sentinel)"] <--> A["2 (index 0)"]
  A <--> B["3 (index 1)"]
  B <--> T["tail (sentinel)"]
```

Ba thao tác trên doubly linked list có sentinel:

- **get(i)**: nếu `i < size/2` thì đi xuôi từ `head.next`, ngược lại đi ngược từ `tail.prev`. Số bước tối đa là `size/2`, vẫn O(n) nhưng nhanh gấp đôi. Ví dụ lấy index 1 trong danh sách 2 phần tử: đi từ sentinel `tail` lùi một bước là tới.
- **insert(i, v)**: tìm `succ` là node đang ở vị trí `i` (hoặc sentinel `tail` nếu `i == size`), `pred = succ.prev`. Tạo node mới rồi gán **bốn** con trỏ: `node.prev = pred; node.next = succ; pred.next = node; succ.prev = node;`. Ví dụ chèn 5 vào index 1: `pred` là 2, `succ` là 3, kết quả `2 ⇄ 5 ⇄ 3`.
- **delete(i)**: lấy `node` ở vị trí `i`, `pred = node.prev`, `succ = node.next`, rồi `pred.next = succ; succ.prev = pred;`. Khi đã cầm node trong tay thì chỉ là O(1), không cần tìm node đứng trước như singly list. Ví dụ xoá index 1 (node 3) ở danh sách `2 ⇄ 3`: node 2 nối thẳng vào sentinel `tail`.

```java
public class MyDoublyLinkedList {
    private static final class Node {
        int val;
        Node prev, next;
        Node(int val) { this.val = val; }
    }

    private final Node head = new Node(0); // sentinel, không chứa dữ liệu thật
    private final Node tail = new Node(0); // sentinel
    private int size;

    public MyDoublyLinkedList() {
        head.next = tail;
        tail.prev = head;
    }

    // Đi từ đầu gần hơn: tối đa size/2 bước.
    private Node node(int index) {
        if (index < 0 || index >= size) {
            throw new IndexOutOfBoundsException("index " + index + ", size " + size);
        }
        if (index < size / 2) {
            Node cur = head.next;
            for (int i = 0; i < index; i++) cur = cur.next;
            return cur;
        }
        Node cur = tail.prev;
        for (int i = size - 1; i > index; i--) cur = cur.prev;
        return cur;
    }

    public int get(int index) { return node(index).val; }

    // index == size nghĩa là thêm vào cuối. Không có nhánh riêng cho list rỗng/đầu/cuối.
    public void insert(int index, int value) {
        if (index < 0 || index > size) {
            throw new IndexOutOfBoundsException("index " + index + ", size " + size);
        }
        Node succ = (index == size) ? tail : node(index);
        Node pred = succ.prev;
        Node n = new Node(value);
        n.prev = pred;
        n.next = succ;
        pred.next = n;
        succ.prev = n;
        size++;
    }

    public int delete(int index) {
        Node n = node(index);
        Node pred = n.prev, succ = n.next;
        pred.next = succ;
        succ.prev = pred;
        n.prev = n.next = null; // cắt liên kết cũ, giúp GC và tránh dùng nhầm
        size--;
        return n.val;
    }

    @Override
    public String toString() {
        StringBuilder sb = new StringBuilder("[");
        for (Node cur = head.next; cur != tail; cur = cur.next) {
            if (cur != head.next) sb.append(", ");
            sb.append(cur.val);
        }
        return sb.append(']').toString();
    }
}
```

Chạy thử: `insert(0, 2); insert(1, 3)` cho `[2, 3]`, `get(1)` trả 3; `insert(1, 5)` cho `[2, 5, 3]`; `delete(2)` trả 3 và còn `[2, 5]`; xoá hết rồi `insert(0, 7)` vẫn chạy đúng mà không cần nhánh "list rỗng".

:::tradeoff[Sentinel node hay kiểm tra null ở từng thao tác]{level=mid}
- **Sentinel**: tốn thêm một hoặc hai node cố định (vài chục byte cho mỗi danh sách), đổi lại code chèn/xoá chỉ có một đường đi, không có `if (head == null)`, `if (node == tail)`. Ít nhánh thì ít bug, dễ chứng minh đúng hơn. Hợp khi tự cài cấu trúc dữ liệu: LRU cache, bài "Design Linked List" trên LeetCode, các list nội bộ trong kernel.
- **Không sentinel (dùng null)**: không tốn node thừa, nhưng mỗi thao tác phải xử lý riêng list rỗng, phần tử đầu, phần tử cuối. `java.util.LinkedList` chọn cách này: `first`/`last` có thể là `null`, và các method `linkFirst`, `linkLast`, `unlink` đều có nhánh cho trường hợp đó.
- Khi duyệt danh sách có sentinel, điều kiện dừng là `cur != tail` chứ không phải `cur != null`; quên điều này thì sẽ in ra cả giá trị giả của sentinel.
:::

:::pitfall[Chèn vào doubly linked list phải cập nhật đủ bốn con trỏ]{level=junior}
Với singly list, chèn chỉ cần gán hai con trỏ. Với doubly list cần **bốn**: `node.prev`, `node.next`, `pred.next`, `succ.prev`. Lỗi hay gặp là quên `succ.prev = node`: duyệt xuôi thì thấy đúng, nhưng duyệt ngược (hoặc `get` từ phía `tail`) sẽ nhảy qua node mới, và lần xoá sau làm hỏng cấu trúc. Thứ tự an toàn: lấy sẵn `pred` và `succ` vào biến cục bộ trước, gán hai con trỏ của node mới, rồi mới sửa `pred.next` và `succ.prev`. Khi xoá cũng vậy: phải sửa cả `pred.next` lẫn `succ.prev`. Cách kiểm tra nhanh: sau mỗi thao tác, duyệt xuôi và duyệt ngược phải ra cùng một dãy (đảo thứ tự).
:::

:::til[java.util.LinkedList không dùng sentinel nhưng get(i) cũng đi từ đầu gần hơn]{level=mid}
`java.util.LinkedList` giữ `first` và `last` có thể `null` (không có node giả). Method nội bộ `node(int index)` kiểm tra `index < (size >> 1)`: nếu đúng thì đi xuôi từ `first`, ngược lại đi ngược từ `last`. Vì vậy `list.get(size - 1)` là O(1), nhưng `get` ở giữa vẫn tốn khoảng n/2 bước. Duyệt `LinkedList` bằng `for (int i...) list.get(i)` là O(n²); hãy dùng for-each hoặc `Iterator`.
:::

## 3. Stack (ngăn xếp)

Stack hoạt động theo kiểu **LIFO** (Last In, First Out): phần tử vào sau cùng được lấy ra đầu tiên, giống chồng đĩa. Người dùng chỉ được đụng vào **đỉnh** (top).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `push(x)` | Đặt x lên đỉnh | O(1) |
| `pop()` | Lấy và xoá phần tử ở đỉnh | O(1) |
| `peek()` | Xem phần tử ở đỉnh, không xoá | O(1) |
| `isEmpty()` | Stack có rỗng không | O(1) |
| `isFull()` | Stack đầy chưa (chỉ có nghĩa với stack có giới hạn) | O(1) |
| `size()` | Số phần tử hiện có | O(1) |

Ứng dụng: call stack khi gọi hàm, undo/redo, kiểm tra ngoặc hợp lệ, đổi biểu thức trung tố sang hậu tố, DFS, nút "Back" của trình duyệt.

**Hạn chế:** stack không cho truy cập ngẫu nhiên. Về mặt khái niệm, không có "phần tử thứ i" để lặp bằng `for` theo index; muốn xem hết thì phải lấy ra lần lượt cho đến khi rỗng:

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("a");
stack.push("b");
stack.push("c");
while (!stack.isEmpty()) {
    System.out.println(stack.pop());   // c, b, a
}
```

> Lưu ý: `java.util.Stack` vì kế thừa `Vector` nên *lại có* `get(i)`. Đây chính là một lỗi thiết kế, xem [phần 4 của cụm bài](/posts/java-collections-ben-trong-jdk).

## 4. Queue (hàng đợi)

Queue hoạt động theo kiểu **FIFO** (First In, First Out): ai đến trước được phục vụ trước, như xếp hàng mua vé. Thêm vào **cuối** (rear), lấy ra ở **đầu** (front).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `enqueue(x)` | Thêm x vào cuối | O(1) |
| `dequeue()` | Lấy và xoá phần tử ở đầu | O(1) |
| `peek()` | Xem phần tử ở đầu, không xoá | O(1) |
| `size()` | Số phần tử | O(1) |

Ứng dụng: BFS, hàng đợi job, buffer giữa producer và consumer, message queue (Kafka, RabbitMQ là "queue" ở mức hệ thống), thread pool (`ThreadPoolExecutor` dùng một `BlockingQueue`).

Giống stack, queue cũng không hỗ trợ truy cập ngẫu nhiên, phải xử lý lần lượt từng phần tử.

:::tradeoff[`offer/poll/peek` hay `add/remove/element` trên Queue]{level=junior}
Trong Java, `Queue` là **interface**, không phải class. Mỗi thao tác có hai phiên bản:

| | Ném exception khi lỗi | Trả giá trị đặc biệt |
| --- | --- | --- |
| Thêm | `add(e)` | `offer(e)` → `false` |
| Lấy & xoá | `remove()` | `poll()` → `null` |
| Xem | `element()` | `peek()` → `null` |

Với queue có giới hạn (ví dụ `ArrayBlockingQueue`), `offer` an toàn hơn `add`.
:::

## Xem minh hoạ trực quan

Các trang animation dưới đây (từ sách của Y. Daniel Liang) giúp thấy rõ từng bước, nên mở ra bấm thử khi ôn:

- ArrayList: <https://liveexample.pearsoncmg.com/dsanimation13ejava/ArrayListeBook.html>
- LinkedList: <https://liveexample.pearsoncmg.com/dsanimation/LinkedListeBook.html>
- Stack: <https://liveexample.pearsoncmg.com/dsanimation/StackeBook.html>
- Queue: <https://liveexample.pearsoncmg.com/dsanimation/QueueeBook.html>

## Bài tập

### Bài 1 và 2: Quiz stack và queue

**Stack:** tạo stack rỗng, push 18, 2, 6; pop và in; push 17; pop và in; in peek; in size.

- Sau 3 lần push: `[18, 2, 6]` (đỉnh là 6). Pop → **6**.
- Push 17: `[18, 2, 17]`. Pop → **17**.
- Peek → **2**. Size → **2**.
- Đáp án: **6, 17, 2, 2**, tức là phương án B.

**Queue:** enqueue 11, 2, 16; dequeue và in; enqueue 17; dequeue và in; in peek; in size.

- Sau 3 lần enqueue: `[11, 2, 16]` (đầu là 11). Dequeue → **11**.
- Enqueue 17: `[2, 16, 17]`. Dequeue → **2**.
- Peek → **16**. Size → **2**.
- Đáp án: **11, 2, 16, 2**, tức là phương án C.

Mình đã chạy lại cả hai bằng `ArrayDeque` để chắc chắn.

### Bài 3: Dùng Stack đảo ngược chuỗi

```java
static String reverse(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) stack.push(c);
    StringBuilder sb = new StringBuilder(s.length());
    while (!stack.isEmpty()) sb.append(stack.pop());
    return sb.toString();
}
```

Bài này để luyện LIFO; trong code thật thì dùng `new StringBuilder(s).reverse()`.

:::pitfall[Đảo chuỗi theo từng `char` làm hỏng emoji (surrogate pair)]{level=mid}
Đảo chuỗi bằng cách duyệt theo `char` (ví dụ push từng `char` vào stack rồi pop ra) sẽ làm hỏng các ký tự ngoài BMP như emoji (surrogate pair), còn `StringBuilder.reverse()` xử lý đúng trường hợp này.
:::

### Bài 4: Dùng Queue in dãy số theo đúng thứ tự nhập

```java
Scanner in = new Scanner(System.in);
int n = in.nextInt();
Queue<Integer> queue = new ArrayDeque<>();
for (int i = 0; i < n; i++) queue.offer(in.nextInt());
while (!queue.isEmpty()) System.out.print(queue.poll() + " ");
```

FIFO nên thứ tự in ra trùng với thứ tự nhập vào.

### Bài 5: Kiểm tra dãy ngoặc hợp lệ

Đề: cho một chuỗi chứa các loại ngoặc `()`, `[]`, `{}` lẫn ký tự khác, kiểm tra mọi ngoặc có được đóng đúng loại và đúng thứ tự không. Ví dụ `"([]{})"` hợp lệ; `"(]"`, `"(()"`, `"())"`, `"}{"` không hợp lệ. Đây là bài stack kinh điển trong phỏng vấn.

Ý tưởng: ngoặc mở thì push; ngoặc đóng thì phải khớp với ngoặc mở **gần nhất chưa đóng**, đúng là phần tử ở đỉnh stack (LIFO).

```java
static boolean isBalanced(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (int i = 0; i < s.length(); i++) {
        char c = s.charAt(i);
        switch (c) {
            case '(', '[', '{' -> stack.push(c);
            case ')', ']', '}' -> {
                if (stack.isEmpty()) return false;            // đóng mà chưa mở: "())"
                if (stack.pop() != matching(c)) return false; // sai loại: "(]"
            }
            default -> { }                                     // bỏ qua ký tự khác
        }
    }
    return stack.isEmpty();                                    // còn ngoặc mở chưa đóng: "(()"
}

private static char matching(char close) {
    return switch (close) {
        case ')' -> '(';
        case ']' -> '[';
        default -> '{';
    };
}
// "" -> true, "([]{})" -> true, "if (a[i] == b) { x(); }" -> true
// "(]" -> false, "(()" -> false, "())" -> false, "}{" -> false
```

O(n) thời gian, O(n) bộ nhớ trong trường hợp xấu nhất (toàn ngoặc mở). Ba nhánh trả về `false` ứng với ba kiểu sai khác nhau, nên khi phỏng vấn hãy nói rõ từng nhánh bắt lỗi gì. Nếu chỉ có **một** loại ngoặc thì không cần stack: một biến đếm `depth` là đủ (gặp `(` thì tăng, gặp `)` thì giảm, âm là sai). Mình đã chạy lời giải với 8 chuỗi ở trên.

## Câu hỏi phỏng vấn

### Junior

:::interview[Array và ArrayList khác nhau thế nào?]{level=junior}
Array có kích thước cố định sau khi tạo, chứa được primitive (`int[]`). ArrayList là mảng động bọc một `Object[]`, tự tăng kích thước, chỉ chứa object (nên `int` bị boxing thành `Integer`), có sẵn nhiều method tiện ích và generic.
:::

:::interview[Stack và Queue khác nhau thế nào? Cho ví dụ ứng dụng.]{level=junior}
Stack là LIFO, chỉ thao tác ở đỉnh: call stack, undo, kiểm tra ngoặc, DFS. Queue là FIFO, thêm ở cuối lấy ở đầu: BFS, hàng đợi job, buffer producer/consumer.
:::

:::interview[Tại sao truy cập phần tử thứ i của mảng là O(1), còn của linked list là O(n)?]{level=junior}
Mảng nằm liền kề nên địa chỉ tính thẳng bằng `base + i * size`. Linked list không có công thức địa chỉ, phải đi theo `next` từ `head` qua i node.
:::

:::interview[Singly linked list và doubly linked list khác nhau thế nào?]{level=junior}
Node của singly list chỉ có `next`, nên chỉ duyệt được một chiều và muốn xoá một node phải biết node đứng trước nó; xoá phần tử cuối vẫn O(n) dù có `tail`. Node của doubly list có thêm `prev`: duyệt hai chiều, xoá một node đã có trong tay là O(1), xoá cuối O(1). Đổi lại mỗi node tốn thêm một tham chiếu. `java.util.LinkedList` là doubly linked list.
:::

### Mid

:::interview[offer/poll/peek khác add/remove/element thế nào?]{level=mid}
Nhóm `offer/poll/peek` báo lỗi bằng giá trị trả về (`false`/`null`); nhóm `add/remove/element` ném exception (`IllegalStateException`, `NoSuchElementException`). Với queue có giới hạn hoặc khi rỗng là chuyện bình thường, dùng nhóm đầu.
:::

:::interview[Cài đặt queue bằng hai stack thế nào? Độ phức tạp ra sao?]{level=mid}
Dùng stack `in` để nhận phần tử (`offer` = push vào `in`) và stack `out` để trả ra. Khi `poll` mà `out` rỗng thì đổ toàn bộ `in` sang `out`; việc đổ làm đảo thứ tự nên đỉnh `out` chính là phần tử vào sớm nhất. Một lần `poll` có thể tốn O(n), nhưng mỗi phần tử chỉ được chuyển từ `in` sang `out` đúng một lần, nên chi phí **amortized** là O(1) cho mỗi thao tác. Câu hỏi này kiểm tra hiểu LIFO/FIFO và phân tích amortized.
:::

:::interview[Sentinel (dummy) node là gì và vì sao nó làm code linked list gọn hơn?]{level=mid}
Sentinel là một node giả không chứa dữ liệu thật và luôn tồn tại, kể cả khi danh sách rỗng. Với sentinel ở đầu và cuối, mọi node thật đều có `prev` và `next` khác `null`, nên chèn và xoá chỉ cần một đoạn code: `pred.next = node; succ.prev = node` hoặc `pred.next = succ; succ.prev = pred`. Không còn nhánh riêng cho list rỗng, phần tử đầu, phần tử cuối. Cái giá là một hai node thừa và phải nhớ dừng duyệt ở `cur != tail`. Ví dụ dùng thực tế: LRU cache tự cài bằng `HashMap` + doubly linked list có sentinel.
:::

### Senior

:::interview[Vì sao cache locality có thể quan trọng hơn Big-O?]{level=senior}
Big-O bỏ qua hằng số. Một cache miss tốn ~100 ns, còn đọc từ L1 ~1 ns. Duyệt mảng liền kề tận dụng cache line 64 byte và prefetcher; duyệt linked list là pointer chasing, mỗi bước có thể miss. Vì vậy chèn giữa O(n) của ArrayList (một lần `arraycopy` liền khối) thường nhanh hơn việc *tìm tới* vị trí O(n) trên LinkedList, dù cả hai đều O(n).
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| contiguous memory | /kənˈtɪɡjuəs/ | bộ nhớ liền kề | "Arrays store elements in contiguous memory, so index access is constant time." |
| node | /noʊd/ | nút | "Each node holds a value and a reference to the next node." |
| pointer / reference | /ˈpɔɪntər/ | con trỏ / tham chiếu | "Inserting only requires updating two references." |
| traverse | /trəˈvɜːrs/ | duyệt qua | "To find the k-th element we have to traverse the list from the head." |
| LIFO / FIFO | /ˈlaɪfoʊ/ /ˈfaɪfoʊ/ | vào sau ra trước / vào trước ra trước | "A stack is LIFO, while a queue is FIFO." |
| push / pop / peek | /pʊʃ/ /pɑːp/ /piːk/ | đẩy vào / lấy ra / xem đỉnh | "Peek returns the top element without removing it." |
| enqueue / dequeue | /ɛnˈkjuː/ /diːˈkjuː/ | thêm vào hàng đợi / lấy khỏi hàng đợi | "We enqueue at the tail and dequeue from the head." |
| cache locality | /kæʃ loʊˈkæləti/ | tính cục bộ bộ nhớ đệm | "ArrayList usually wins because of better cache locality." |
| doubly linked list | /ˈdʌbli lɪŋkt lɪst/ | danh sách liên kết đôi | "A doubly linked list lets me remove a node in constant time once I have it." |
| sentinel node | /ˈsɛntɪnəl noʊd/ | node giả canh hai đầu danh sách | "With sentinel head and tail nodes, insert and delete never need a null check." |
| balanced brackets | /ˈbælənst ˈbrækɪts/ | dãy ngoặc hợp lệ | "Checking balanced brackets is a classic stack problem." |

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
