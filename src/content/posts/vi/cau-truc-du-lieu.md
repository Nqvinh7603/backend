---
title: "Cấu trúc dữ liệu tuyến tính: Array, Linked List, Stack và Queue"
description: "Vì sao cùng một vòng lặp mà chạy 3 ms hay 5 giây: chi phí từng thao tác của array, linked list, stack và queue trên đường đi thật của code, cách chọn, và cách duyệt code AI viết dùng sai cấu trúc."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [array, linked-list, stack, queue, cache-locality]
coverIcon: "lucide:binary"
---

> Cụm bài **Cấu trúc dữ liệu**: **1. Array, Linked List, Stack, Queue** · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  Q{"Thao tác chạy nhiều nhất"} -->|"lấy theo index, duyệt"| A["ArrayList"]
  Q -->|"thêm, lấy ở một hay hai đầu"| D["ArrayDeque"]
  Q -->|"chèn, xoá tại node đang giữ"| L["linked list (hiếm)"]
```

- Chi phí một thao tác phụ thuộc cách dữ liệu nằm trong bộ nhớ: ô liền kề hay node rời nối bằng con trỏ.
- Array đọc phần tử thứ `i` O(1); chèn, xoá ở đầu hoặc giữa O(n) vì phải dịch.
- Linked list chèn, xoá O(1) **khi đã có node**, nhưng tìm tới node là O(n) và hay cache miss.
- Stack (LIFO) và queue (FIFO) chỉ đụng một hoặc hai đầu, mọi thao tác O(1).
- Trong Java: mặc định `ArrayList`, stack và queue dùng `ArrayDeque`; `get(i)` trên `LinkedList` trong vòng lặp là O(n²).

**Đọc tiếp nếu:** code của bạn có hàng đợi tự viết, có `LinkedList`, hoặc bạn sắp duyệt code AI viết chọn cấu trúc "vì chèn O(1)".
:::

::::sheet
### Array: các ô liền kề
Mảng là dãy phần tử cùng kiểu nằm ở các ô nhớ **liền kề**, nên địa chỉ ô `i` tính thẳng: `base + i * size`. Đọc theo index là O(1).

| | Mảng tĩnh | Mảng động |
| --- | --- | --- |
| Kích thước | Cố định sau khi tạo | Tự tăng khi đầy |
| Java | `int[]`, `String[]` | `ArrayList<E>` |
| Khi đầy | Không đổi được | Tạo mảng lớn hơn, copy sang |

### Linked list: node nối nhau
Mỗi phần tử là một **node** rời, giữ dữ liệu và tham chiếu `next`. Chèn/xoá O(1) **khi đã có node**, nhưng tìm tới node là O(n).

```mermaid
flowchart LR
  H(["head"]) --> A["10"]
  A --> B["20"]
  B --> C["30"]
```

### Array hay linked list
Big-O nói linked list chèn rẻ, nhưng CPU đọc theo **cache line** 64 byte. Mảng liền kề được đọc trước; linked list nhảy con trỏ, dễ cache miss.

| | ArrayList | LinkedList |
| --- | --- | --- |
| Đọc theo index | O(1) | O(n) |
| Chèn/xoá ở đầu | O(n) | O(1) |
| Bộ nhớ mỗi phần tử | 4 byte | ~24 byte |

### Doubly list và sentinel
**Sentinel** là node giả luôn tồn tại ở hai đầu, nên node thật nào cũng có `prev`, `next` khác `null`. Chèn phải gán đủ bốn con trỏ.

```java
Node pred = succ.prev;
node.prev = pred;
node.next = succ;
pred.next = node;
succ.prev = node; // hay bị quên
```

### Stack và queue
**Stack** là LIFO, chỉ đụng đỉnh, như chồng đĩa. **Queue** là FIFO, thêm cuối lấy đầu, như hàng mua vé. Mọi thao tác O(1).

- Stack: call stack, undo, kiểm tra ngoặc, DFS
- Queue: BFS, hàng đợi job, thread pool
- Java: dùng `ArrayDeque` cho cả hai
- `offer/poll/peek` trả `false`/`null` thay vì ném exception

### Ghi nhớ
- Mặc định `ArrayList`; stack hay queue thì `ArrayDeque`.
- Mảng Java luôn là object trên heap.
- Xoá cuối trên singly list vẫn O(n), kể cả có `tail`.
- Stack và queue không có truy cập ngẫu nhiên.
### Điểm phỏng vấn
- Vì sao đọc mảng O(1), linked list O(n)? → Mảng tính thẳng địa chỉ, list phải duyệt.
- Queue bằng hai stack? → Đổ `in` sang `out` khi rỗng, amortized O(1).
- Cache locality hơn Big-O thế nào? → Cache miss ~100 ns, đọc L1 ~1 ns.
### Lỗi thường gặp
- Tin Big-O mà chọn `LinkedList`: `ArrayList` thường nhanh hơn, kể cả chèn giữa.
- Chèn vào doubly list quên `succ.prev = node`, duyệt ngược bị sai.
- Nghĩ mảng tĩnh Java nằm trên stack như trong C.
::::

## 1. Vấn đề thật

Batch job duyệt 100.000 đơn bằng `for (int i = 0; i < orders.size(); i++) orders.get(i)` chạy vài mili giây. Đổi `ArrayList` sang `LinkedList` "cho chèn nhanh", job lên **khoảng 5 giây**. Hàng đợi viết bằng `ArrayList.remove(0)` cũng thế: lấy hết 100.000 job tốn ~370 ms, `ArrayDeque.poll()` dưới 2 ms.

## 2. Vì sao cùng một dòng code mà chi phí khác nhau

**Ý chính:** chi phí một thao tác là số ô nhớ nó phải chạm tới nhân với giá mỗi lần chạm; cách dữ liệu nằm trong bộ nhớ quyết định cả hai.

Mảng (array) đặt phần tử ở các ô **liền kề**: ô thứ `i` nằm ở `base + i * size`, tới thẳng, và CPU nạp sẵn cả cache line 64 byte. Danh sách liên kết (linked list) rải node khắp heap: tới phần tử thứ `i` phải đi qua `i` node, mỗi bước có thể là một cache miss (~100 ns, đọc L1 ~1 ns).

```mermaid
flowchart LR
  subgraph AR["Array: ô liền kề, tính thẳng địa chỉ"]
    a0["0"] --- a1["1"] --- a2["2"] --- a3["3"]
  end
  subgraph LL["Linked list: node rời, phải đi từng bước"]
    n0["0"] -->|next| n1["1"] -->|next| n2["2"] -->|next| n3["3"]
  end
```

| Thao tác | Mảng động | Linked list | Stack, queue |
| --- | --- | --- | --- |
| Đọc phần tử thứ `i` | O(1) | O(n) | không có |
| Thêm, xoá ở cuối | O(1) amortized | O(1) nếu có `tail`; xoá cuối singly O(n) | O(1) |
| Thêm, xoá ở đầu | O(n), dịch cả mảng | O(1) | O(1) |
| Chèn giữa | O(n), dịch nửa sau | O(1) khi đã có node, tìm node O(n) | không có |
| Duyệt hết | đọc tuần tự, rất nhanh | nhảy con trỏ, chậm hơn nhiều lần | pop đến khi rỗng |

Không riêng Java: `list.pop(0)` trong Python dịch cả mảng nên tài liệu Python khuyên dùng `collections.deque`; slice của Go, `List<T>` của C# và mảng JavaScript cũng là mảng động.

## 3. Mô hình tư duy

**Ý chính:** liệt kê thao tác trên đường đi nóng (hot path), chọn cấu trúc làm rẻ thao tác chạy nhiều nhất; Big-O hoà thì mảng thắng nhờ cache.

Hỏi theo thứ tự: cần lấy theo vị trí `i`? Thì mảng động. Chỉ thêm, lấy ở một hay hai đầu? Thì stack hoặc queue. Đang giữ sẵn node và liên tục chuyển nó đi chỗ khác (LRU cache)? Thì linked list đôi kèm `HashMap`.

| Cấu trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `int[]`, `String[]` | kích thước biết trước, nhiều số cần lưu gọn | cần thêm, bớt phần tử |
| `ArrayList` | mặc định: đọc theo index, thêm cuối, duyệt | thêm, xoá ở đầu liên tục |
| `ArrayDeque` | stack, queue, thêm và lấy ở hai đầu | cần `get(i)`; nhiều thread dùng chung |
| `ArrayBlockingQueue`, `LinkedBlockingQueue` | producer/consumer nhiều thread, có giới hạn | một thread, không cần chờ |
| `LinkedList` | hiếm: chèn, xoá tại chỗ qua `ListIterator` | gần như mọi trường hợp khác |
| Linked list đôi tự viết + `HashMap` | LRU cache tự cài, chuyển node lên đầu O(1) | `LinkedHashMap` đã đủ |

## 4. Trong Java

**Ý chính:** mặc định `ArrayList`; stack và queue dùng `ArrayDeque`; duyệt `List` bằng for-each hoặc `Iterator`, không bằng `get(i)`.

```java
List<Order> orders = new ArrayList<>();      // mặc định
for (Order o : orders) process(o);           // for-each: O(n) với mọi List

Deque<String> stack = new ArrayDeque<>();    // LIFO
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"

Queue<Job> jobs = new ArrayDeque<>();        // FIFO
jobs.offer(job);                             // thêm cuối
Job next = jobs.poll();                      // lấy đầu, null nếu rỗng

// Tránh trên đường đi nóng:
// for (int i = 0; i < linked.size(); i++) linked.get(i);  // O(n²)
// arrayList.remove(0);                                     // O(n) mỗi lần
```

Ngôn ngữ khác: Go dùng slice và `container/list`; C# có `List<T>`, `LinkedList<T>`, `Stack<T>`, `Queue<T>`; Python có `list` và `collections.deque`. Chưa quen Big-O thì đọc [bài Big-O](/posts/thuat-toan-co-ban) trước; [phần 4](/posts/java-collections-ben-trong-jdk) mở JDK xem `ArrayList`, `ArrayDeque`, `HashMap` chạy thế nào.

::::deep[Array: mảng tĩnh, mảng động và mảng Java nằm trên heap]
**Ý chính:** dãy phần tử **cùng kiểu**, **có thứ tự**, nằm ở các ô nhớ **liền kề**, nên đọc theo index là O(1).

Địa chỉ phần tử thứ `i` tính thẳng: `base + i * elementSize`. Cần 10 số thì dùng một mảng, không khai báo 10 biến `a0`, `a1`, ...

```java
int[] scores = new int[10];          // 10 phần tử, mặc định = 0
for (int i = 0; i < scores.length; i++) {
    scores[i] = i * 10;
}
int sum = 0;
for (int s : scores) sum += s;
```

**Mảng tĩnh và mảng động**

| | Mảng tĩnh (static array) | Mảng động (dynamic array) |
| --- | --- | --- |
| Kích thước | Cố định sau khi tạo | Tự tăng khi đầy |
| Ví dụ Java | `int[]`, `String[]` | `ArrayList<E>` |
| Cách hoạt động | Một khối nhớ liền kề | Bọc một mảng tĩnh, khi đầy thì tạo mảng lớn hơn và copy sang |

Mảng Java luôn là object trên **heap**, tạo lúc runtime bằng `new`; khác mảng cục bộ trong C/C++.

**Mảng Java nằm ở đâu trong bộ nhớ**

:::pitfall[Mảng trong Java luôn nằm trên heap, không phải stack]{level=junior}
Hay gặp câu mảng tĩnh "được cấp phát lúc biên dịch" và "nằm trên stack". Điều này đúng với mảng cục bộ trong C/C++, **không đúng với Java**.

- Mọi mảng Java là object, tạo lúc chạy (runtime) bằng `new`, nằm trên **heap**. Trên stack chỉ có biến tham chiếu `scores`.
- Kích thước có thể là biến (`new int[n]`), nhưng tạo xong thì không đổi được.
- JIT có thể tối ưu bằng escape analysis, nhưng đó là chi tiết của JVM, không phải ngữ nghĩa của ngôn ngữ.
- Cú pháp đúng là `int[] nums = new int[10];`, không phải `int nums = new int[10]`.
:::
::::

::::deep[Linked list: singly, doubly và biến thể vòng]
**Ý chính:** mỗi phần tử là một **node** riêng, nối bằng tham chiếu; chèn/xoá chỉ là nối lại con trỏ, đổi lại mất truy cập theo index.

Nó tránh hai điểm yếu của mảng: cần một khối nhớ liền kề đủ lớn, và chèn/xoá giữa phải **dịch** cả đoạn sau. Mỗi node giữ `data` và `next`; danh sách giữ `head`, thường thêm `tail` và `size`.

```mermaid
flowchart LR
  H([head]) --> A
  A["data: 10 | next"] --> B["data: 20 | next"]
  B --> C["data: 30 | next"]
  C --> N((null))
  T([tail]) --> C
```

**Singly và doubly linked list**

| Loại | Node trỏ tới | Đổi lại |
| --- | --- | --- |
| **Singly** | Chỉ node **sau** | Chỉ duyệt một chiều |
| **Doubly** | Node **trước** (`prev`) và **sau** (`next`) | Duyệt hai chiều, xoá node đã biết O(1), tốn thêm một tham chiếu |

`java.util.LinkedList` là **doubly linked list**.

**Biến thể vòng: circular và circular doubly linked list**

- **Circular linked list**: node cuối trỏ về node đầu, hữu ích cho round-robin.
- **Circular doubly linked list**: kết hợp cả hai. `next` của node cuối trỏ về node đầu, `prev` của node đầu trỏ về node cuối, nên đi vòng được theo cả hai chiều và từ bất kỳ node nào cũng tới được mọi node.
- Dùng cho playlist (bài kế/bài trước, hết thì quay vòng), lập lịch round-robin, và cài LRU cache với **một** sentinel duy nhất: `sentinel.next` là phần tử mới nhất, `sentinel.prev` là phần tử cũ nhất cần loại.
::::

::::deep[Linked list: get, insert, delete và vì sao xoá cuối singly vẫn O(n)]
**Các thao tác cơ bản**

| Thao tác | Cách làm | Chi phí |
| --- | --- | --- |
| **get(index)** | Đi từ `head` qua từng node | O(n) |
| **insert(index, value)** | Tìm node đứng trước (O(n)), nối lại hai con trỏ (O(1)) | Đầu O(1); cuối O(1) nếu có `tail` |
| **delete(index)** | Cho node đứng trước "nhảy qua" node bị xoá | Đầu O(1); cuối trên singly vẫn O(n), kể cả có `tail` |

```mermaid
flowchart LR
  subgraph "Chèn X vào giữa A và B"
    A1[A] -. "next cũ" .-> B1[B]
    A1 -- "1. A.next = X" --> X1[X]
    X1 -- "2. X.next = B" --> B1
  end
```

Lưu `A.next` (tức B) **trước** khi ghi đè, nếu không sẽ mất phần còn lại của danh sách.

**Vì sao xoá cuối trên singly list vẫn O(n)**

Phải tìm node áp chót để sửa `next` của nó, mà singly list không đi lùi được từ `tail`.
::::

::::deep[Array hay linked list: bảng so sánh đầy đủ và cache locality]
**So sánh Array và Linked List**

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

Nhờ CPU cache, `ArrayList` thường **nhanh hơn** `LinkedList`, kể cả khi chèn giữa. Mặc định dùng `ArrayList`; cần queue/stack thì `ArrayDeque`.

**Cache locality: vì sao ArrayList thắng dù cùng Big-O**

:::til[Cache locality khiến ArrayList thường nhanh hơn LinkedList, kể cả khi chèn giữa]{level=mid}
CPU không đọc RAM từng byte mà đọc từng **cache line** (thường 64 byte).

- Duyệt một `int[]`: một lần đọc mang về 16 phần tử, và bộ prefetcher đoán trước được địa chỉ tiếp theo.
- Duyệt linked list: mỗi bước là một lần nhảy con trỏ tới chỗ khác (pointer chasing), dễ cache miss. Một lần miss xuống RAM tốn khoảng 100 ns, gấp hàng trăm lần một phép cộng.
- Vì vậy kể cả chèn ở giữa, `ArrayList` thường **vẫn nhanh hơn** `LinkedList` với kích thước vừa phải: `System.arraycopy` dịch một khối nhớ liền kề cực nhanh, còn `LinkedList` mất phần lớn thời gian để *đi tới* vị trí cần chèn.

Quy tắc thực tế: mặc định dùng `ArrayList`. Cần hàng đợi/stack thì dùng `ArrayDeque`. `LinkedList` hiếm khi là lựa chọn tốt nhất.
:::
::::

::::deep[Sentinel node và code đầy đủ MyDoublyLinkedList]
**Sentinel node và các thao tác trên doubly linked list**

**Sentinel node** (dummy node) là node giả **luôn tồn tại**, không chứa dữ liệu thật. Có hai sentinel `head` và `tail` thì node thật nào cũng có `prev`, `next` khác `null`, nên chèn/xoá dùng chung một đoạn code, không còn nhánh `if (head == null)`.

```mermaid
flowchart LR
  H["head (sentinel)"] <--> A["2 (index 0)"]
  A <--> B["3 (index 1)"]
  B <--> T["tail (sentinel)"]
```

| Thao tác | Cách làm |
| --- | --- |
| **get(i)** | `i < size/2` thì đi xuôi từ `head.next`, ngược lại đi ngược từ `tail.prev`: tối đa `size/2` bước |
| **insert(i, v)** | `succ` ở vị trí `i` (hoặc `tail` nếu `i == size`), `pred = succ.prev`; gán **bốn** con trỏ |
| **delete(i)** | `pred = node.prev`, `succ = node.next`, rồi `pred.next = succ; succ.prev = pred;`: O(1) khi đã có node |

Lỗi hay gặp nhất: quên `succ.prev = node`, duyệt ngược sẽ sai.

**Code đầy đủ MyDoublyLinkedList với hai sentinel, ví dụ từng thao tác và kết quả chạy thử**

Phần lớn bug khi tự cài linked list nằm ở **trường hợp biên** (danh sách rỗng, chèn vào đầu, xoá phần tử cuối). Sentinel giống hai tấm chặn sách ở hai đầu kệ: cuốn nào cũng có hàng xóm hai bên. Trong sơ đồ, hai sentinel giá trị 0 (giá trị gì cũng được, không ai đọc nó). `get(i)` vẫn O(n) nhưng nhanh gấp đôi; `delete` không cần tìm node đứng trước như singly list. Bốn con trỏ khi chèn: `node.prev`, `node.next`, `pred.next`, `succ.prev`.

Ví dụ trên danh sách `2 ⇄ 3`:

- **get(1)**: đi từ sentinel `tail` lùi một bước là tới.
- **insert(1, 5)**: `pred` là 2, `succ` là 3, kết quả `2 ⇄ 5 ⇄ 3`.
- **delete(1)** (node 3) ở danh sách `2 ⇄ 3`: node 2 nối thẳng vào sentinel `tail`.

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
::::

::::deep[Bẫy bốn con trỏ, sentinel so với null, và java.util.LinkedList bên trong]
:::pitfall[Chèn vào doubly linked list phải cập nhật đủ bốn con trỏ]{level=junior}
Singly list chèn chỉ cần hai con trỏ. Doubly list cần **bốn**: `node.prev = pred; node.next = succ; pred.next = node; succ.prev = node;`.

- Lỗi hay gặp: quên `succ.prev = node`. Duyệt xuôi vẫn đúng, nhưng duyệt ngược (hoặc `get` từ phía `tail`) nhảy qua node mới, và lần xoá sau làm hỏng cấu trúc.
- Thứ tự an toàn: lấy sẵn `pred` và `succ` vào biến cục bộ, gán hai con trỏ của node mới, rồi mới sửa `pred.next` và `succ.prev`.
- Khi xoá cũng phải sửa cả `pred.next` lẫn `succ.prev`.
- Kiểm tra nhanh: sau mỗi thao tác, duyệt xuôi và duyệt ngược phải ra cùng một dãy (đảo thứ tự).
:::

:::tradeoff[Sentinel node hay kiểm tra null ở từng thao tác]{level=mid}
- **Sentinel**: tốn thêm một hoặc hai node cố định (vài chục byte cho mỗi danh sách), đổi lại code chèn/xoá chỉ có một đường đi. Ít nhánh thì ít bug, dễ chứng minh đúng hơn. Hợp khi tự cài cấu trúc dữ liệu: LRU cache, bài "Design Linked List" trên LeetCode, các list nội bộ trong kernel.
- **Không sentinel (dùng null)**: không tốn node thừa, nhưng mỗi thao tác phải xử lý riêng list rỗng, phần tử đầu, phần tử cuối. `java.util.LinkedList` chọn cách này: `first`/`last` có thể là `null`, và `linkFirst`, `linkLast`, `unlink` đều có nhánh cho trường hợp đó.
- Duyệt danh sách có sentinel thì dừng ở `cur != tail`, không phải `cur != null`; quên là in ra cả giá trị giả của sentinel.
:::

:::til[java.util.LinkedList không dùng sentinel nhưng get(i) cũng đi từ đầu gần hơn]{level=mid}
`java.util.LinkedList` giữ `first` và `last` có thể `null` (không có node giả). Method nội bộ `node(int index)` kiểm tra `index < (size >> 1)`: nếu đúng thì đi xuôi từ `first`, ngược lại đi ngược từ `last`.

Vì vậy `list.get(size - 1)` là O(1), nhưng `get` ở giữa vẫn tốn khoảng n/2 bước. Duyệt `LinkedList` bằng `for (int i...) list.get(i)` là O(n²); hãy dùng for-each hoặc `Iterator`.
:::
::::

::::deep[Stack: thao tác, ứng dụng và `java.util.Stack`]
**Ý chính:** **LIFO** (Last In, First Out), như chồng đĩa: chỉ được đụng vào **đỉnh** (top).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `push(x)` | Đặt x lên đỉnh | O(1) |
| `pop()` | Lấy và xoá phần tử ở đỉnh | O(1) |
| `peek()` | Xem phần tử ở đỉnh, không xoá | O(1) |
| `isEmpty()` | Stack có rỗng không | O(1) |
| `isFull()` | Stack đầy chưa (chỉ có nghĩa với stack có giới hạn) | O(1) |
| `size()` | Số phần tử hiện có | O(1) |

Dùng cho call stack, undo/redo, kiểm tra ngoặc, đổi trung tố sang hậu tố, DFS, nút "Back" của trình duyệt. Không có "phần tử thứ i": muốn xem hết thì pop đến khi rỗng.

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("a");
stack.push("b");
stack.push("c");
while (!stack.isEmpty()) {
    System.out.println(stack.pop());   // c, b, a
}
```

> `java.util.Stack` kế thừa `Vector` nên *lại có* `get(i)`: một lỗi thiết kế, xem [phần 4 của cụm bài](/posts/java-collections-ben-trong-jdk).
::::

::::deep[Queue: thao tác, hai bộ method của `Queue`, BFS và DFS]
**Ý chính:** **FIFO** (First In, First Out), như hàng mua vé: thêm vào **cuối** (rear), lấy ra ở **đầu** (front).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `enqueue(x)` | Thêm x vào cuối | O(1) |
| `dequeue()` | Lấy và xoá phần tử ở đầu | O(1) |
| `peek()` | Xem phần tử ở đầu, không xoá | O(1) |
| `size()` | Số phần tử | O(1) |

Dùng cho BFS, hàng đợi job, buffer producer/consumer, message queue (Kafka, RabbitMQ), thread pool (`ThreadPoolExecutor` dùng `BlockingQueue`). Cũng không có truy cập ngẫu nhiên.

Trong Java, `Queue` là **interface**; mỗi thao tác có hai phiên bản:

| | Ném exception khi lỗi | Trả giá trị đặc biệt |
| --- | --- | --- |
| Thêm | `add(e)` | `offer(e)` → `false` |
| Lấy & xoá | `remove()` | `poll()` → `null` |
| Xem | `element()` | `peek()` → `null` |

**Queue có giới hạn, BFS và DFS**

- `offer/poll/peek` hay `add/remove/element`: với queue có giới hạn (ví dụ `ArrayBlockingQueue`), `offer` an toàn hơn `add`.
- Kafka, RabbitMQ là "queue" ở mức hệ thống.
- Queue cho BFS và stack cho DFS trên đồ thị và lưới, cùng bẫy đánh dấu visited lúc lấy ra thay vì lúc cho vào, có ở [bài luyện phỏng vấn đồ thị và quy hoạch động](/posts/do-thi-va-quy-hoach-dong).
::::

::::deep[Minh hoạ trực quan từng bước]
**Ý chính:** animation từng bước (từ sách của Y. Daniel Liang), nên bấm thử khi ôn.

- ArrayList: <https://liveexample.pearsoncmg.com/dsanimation13ejava/ArrayListeBook.html>
- LinkedList: <https://liveexample.pearsoncmg.com/dsanimation/LinkedListeBook.html>
- Stack: <https://liveexample.pearsoncmg.com/dsanimation/StackeBook.html>
- Queue: <https://liveexample.pearsoncmg.com/dsanimation/QueueeBook.html>
::::

::::deep[Đo lại số ở mục 1: chương trình và kết quả]
Đo thô bằng `System.nanoTime` trên JDK 21 (chưa phải JMH), ba vòng để JIT kịp chạy. Số tuyệt đối tuỳ máy; tỉ lệ giữa các dòng mới là điều cần nhớ.

```java
import java.util.*;
public class Bench {
    public static void main(String[] a) {
        for (int round = 0; round < 3; round++) {
            int n = 100_000;
            List<Integer> al = new ArrayList<>();
            for (int i = 0; i < n; i++) al.add(i);
            long t = System.nanoTime(); long s = 0;
            while (!al.isEmpty()) s += al.remove(0);
            long alq = System.nanoTime() - t;
            Deque<Integer> dq = new ArrayDeque<>();
            for (int i = 0; i < n; i++) dq.offer(i);
            t = System.nanoTime();
            while (!dq.isEmpty()) s += dq.poll();
            long dqq = System.nanoTime() - t;
            List<Integer> ll = new LinkedList<>();
            for (int i = 0; i < n; i++) ll.add(i);
            t = System.nanoTime();
            for (int i = 0; i < ll.size(); i++) s += ll.get(i);
            long llget = System.nanoTime() - t;
            t = System.nanoTime();
            for (int x : ll) s += x;
            long llit = System.nanoTime() - t;
            System.out.printf("ArrayList.remove(0) %d ms | ArrayDeque.poll %.2f ms | LinkedList get(i) loop %d ms | LinkedList for-each %.2f ms (%d)%n",
                alq / 1_000_000, dqq / 1e6, llget / 1_000_000, llit / 1e6, s);
        }
    }
}
```

```text
ArrayList.remove(0) 370 ms | ArrayDeque.poll 1.17 ms | LinkedList get(i) loop 4522 ms | LinkedList for-each 2.08 ms (19999800000)
ArrayList.remove(0) 369 ms | ArrayDeque.poll 0.07 ms | LinkedList get(i) loop 5959 ms | LinkedList for-each 3.54 ms (19999800000)
ArrayList.remove(0) 363 ms | ArrayDeque.poll 0.09 ms | LinkedList get(i) loop 4753 ms | LinkedList for-each 0.23 ms (19999800000)
```

Vòng `get(i)` trên `LinkedList` là O(n²): mỗi `get` đi trung bình n/4 bước (từ đầu gần hơn), tổng khoảng 2,5 tỉ bước. `ArrayList.remove(0)` dịch toàn bộ phần còn lại mỗi lần.
::::

## 5. Làm việc với AI

**Ý chính:** AI hay chọn theo Big-O sách giáo khoa ("`LinkedList` vì chèn O(1)") mà không hỏi thao tác nào chạy nhiều nhất; phần đó bạn tự kiểm.

**Giao cho AI:** viết benchmark JMH với dữ liệu cỡ production, sinh test biên (rỗng, một phần tử, chèn đầu, xoá cuối) cho cấu trúc tự viết, đọc profiler tìm method ăn CPU.

**Tự kiểm trong code AI viết:**

- [ ] Không có `get(i)` trong vòng lặp trên `LinkedList`, hay trên một tham số `List` không rõ implementation.
- [ ] Không dùng `ArrayList.remove(0)` hay `add(0, x)` làm hàng đợi; dùng `ArrayDeque`.
- [ ] Không có `java.util.Stack` hay `Vector` trong code mới.
- [ ] Queue nhiều thread dùng chung là `BlockingQueue`, không phải `ArrayDeque`.
- [ ] Queue có giới hạn dùng `offer` và xử lý khi nó trả `false`.
- [ ] Cấu trúc tự viết có test cho list rỗng, chèn đầu, xoá cuối, và duyệt ngược ra đúng dãy đảo.
- [ ] Lời "nhanh hơn" có kèm số đo trên dữ liệu cỡ thật.

**Prompt mẫu:**

```text
Đây là hàm xử lý danh sách đơn hàng, chạy với 100.000 đến 1 triệu phần tử.
1. Liệt kê mọi thao tác trên collection trong vòng lặp, kèm chi phí Big-O
   theo đúng implementation (ArrayList, LinkedList, ArrayDeque...).
2. Chỉ ra thao tác nào thành O(n²) khi n lớn.
3. Đề xuất cấu trúc thay thế, giải thích bằng thao tác chạy nhiều nhất.
4. Viết benchmark JMH so bản cũ và bản mới với n = 100.000.
Chưa sửa code cho tới khi tôi đồng ý với bước 1 và 2.
```

## 6. Bài tập thời AI

**Ý chính:** duyệt code AI viết, chọn thiết kế, đọc sự cố hiệu năng.

### Bài 1: Duyệt hàm `isBalanced` AI viết

AI sinh hàm kiểm tra dãy ngoặc `()`, `[]`, `{}` kèm mô tả "O(n), xử lý mọi trường hợp, đã test với `([]{})` và `(]`". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
static boolean isBalanced(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
        if (c == '(' || c == '[' || c == '{') stack.push(c);
        else if (c == ')' || c == ']' || c == '}') {
            if (stack.isEmpty() || stack.pop() != matching(c)) return false;
        }
    }
    return true;
}
```

::::deep[Lời giải Bài 1]
Lỗi: dòng cuối trả `true` mà không kiểm stack còn ngoặc mở chưa đóng. `"(()"` và `"((("` đều được coi là hợp lệ. Hai test AI nêu không bắt được vì cả hai đều làm stack rỗng.

Test chứng minh: `assertFalse(isBalanced("(()"))` đỏ với code hiện tại. Bộ test đủ ba kiểu sai: đóng mà chưa mở `"())"`, sai loại `"(]"`, còn ngoặc mở `"(()"`, cộng chuỗi rỗng phải ra `true`.

Sửa: `return stack.isEmpty();`. Lời giải đầy đủ, có `matching` và tám chuỗi đã chạy, ở fold "Bài luyện 5" bên dưới.
::::

### Bài 2: Chọn giữa hai thiết kế hàng đợi gửi email

Thread nhận request đẩy job gửi email, 4 worker lấy ra gửi, tối đa 10.000 job chờ. **(A)** `ArrayDeque` bọc trong class tự viết, `synchronized` cùng `wait`/`notifyAll`; **(B)** `ArrayBlockingQueue<>(10_000)`, producer gọi `offer(job, 50, MILLISECONDS)`, worker gọi `take()`. Chọn một, giải thích, rồi nói điều gì đổi khi chạy ba instance và không được mất job lúc restart.

::::deep[Lời giải Bài 2]
- Chọn **(B)**. `ArrayBlockingQueue` là mảng vòng có giới hạn, đã đúng về đồng bộ: `take()` chờ khi rỗng, `offer` có timeout trả `false` khi đầy để producer trả 503 hoặc ghi log. (A) đúng được nhưng dễ sai: quên vòng `while` quanh `wait()`, dùng `notify` thay `notifyAll`, hay quên giới hạn 10.000.
- `ArrayDeque` không thread-safe; dùng chung giữa nhiều thread mà không khoá là hỏng dữ liệu.
- Ba instance và không được mất job: queue trong bộ nhớ của mỗi JVM mất sạch khi restart và không chia việc giữa các instance. Chuyển sang message queue (Kafka, RabbitMQ) hoặc bảng job trong database, worker lấy bằng `SELECT ... FOR UPDATE SKIP LOCKED`.
::::

### Bài 3: Đọc một sự cố

Endpoint xuất báo cáo có p99 60 ms suốt nửa năm. Một khách hàng lớn nhập 150.000 dòng; p99 lên 9 giây, một core CPU 100%, không có lỗi trong log. Profiler: 94% thời gian ở `java.util.LinkedList.node(int)`, gọi từ `ReportService.render`. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `render` duyệt bằng `for (int i...) rows.get(i)` trên một `LinkedList`. `node(int)` là hàm `get` dùng để đi tới phần tử: O(n) mỗi lần, cả vòng O(n²). Với vài nghìn dòng thì không thấy; 150.000 dòng là khoảng 5,6 tỉ bước.
- 15 phút: giới hạn số dòng mỗi lần xuất hoặc chuyển export lớn sang job nền, để khách khác không bị ảnh hưởng.
- Sửa gốc: đổi vòng lặp sang for-each (O(n) với mọi `List`) và đổi nơi tạo list sang `ArrayList`. Thêm benchmark hoặc test hiệu năng với 200.000 dòng, và một mục trong checklist review: "không `get(i)` trên `List` không rõ implementation".
::::

::::deep[Bài luyện 1 và 2: quiz stack và queue, lời giải]
**Stack:** tạo stack rỗng, push 18, 2, 6; pop và in; push 17; pop và in; in peek; in size.

**Queue:** enqueue 11, 2, 16; dequeue và in; enqueue 17; dequeue và in; in peek; in size.

**Lời giải**

**Stack:**

- Sau 3 lần push: `[18, 2, 6]` (đỉnh là 6). Pop → **6**.
- Push 17: `[18, 2, 17]`. Pop → **17**.
- Peek → **2**. Size → **2**.
- Đáp án: **6, 17, 2, 2**, tức là phương án B.

**Queue:**

- Sau 3 lần enqueue: `[11, 2, 16]` (đầu là 11). Dequeue → **11**.
- Enqueue 17: `[2, 16, 17]`. Dequeue → **2**.
- Peek → **16**. Size → **2**.
- Đáp án: **11, 2, 16, 2**, tức là phương án C.

Mình đã chạy lại cả hai bằng `ArrayDeque` để chắc chắn.
::::

::::deep[Bài luyện 3: đảo chuỗi bằng stack, lời giải và bẫy emoji]
Viết hàm `reverse(String s)` đảo ngược chuỗi bằng một stack. Bài này để luyện LIFO; trong code thật thì dùng `new StringBuilder(s).reverse()`.

**Lời giải**

```java
static String reverse(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) stack.push(c);
    StringBuilder sb = new StringBuilder(s.length());
    while (!stack.isEmpty()) sb.append(stack.pop());
    return sb.toString();
}
```

:::pitfall[Đảo chuỗi theo từng `char` làm hỏng emoji (surrogate pair)]{level=mid}
Đảo chuỗi bằng cách duyệt theo `char` (ví dụ push từng `char` vào stack rồi pop ra) sẽ làm hỏng các ký tự ngoài BMP như emoji (surrogate pair), còn `StringBuilder.reverse()` xử lý đúng trường hợp này.
:::
::::

::::deep[Bài luyện 4: in dãy số theo thứ tự nhập bằng queue, lời giải]
Đọc `n` rồi `n` số nguyên, dùng một queue để in lại đúng thứ tự đã nhập.

**Lời giải**

```java
Scanner in = new Scanner(System.in);
int n = in.nextInt();
Queue<Integer> queue = new ArrayDeque<>();
for (int i = 0; i < n; i++) queue.offer(in.nextInt());
while (!queue.isEmpty()) System.out.print(queue.poll() + " ");
```

FIFO nên thứ tự in ra trùng với thứ tự nhập vào.
::::

::::deep[Bài luyện 5: kiểm tra dãy ngoặc hợp lệ, lời giải đầy đủ]
Đề: cho một chuỗi chứa các loại ngoặc `()`, `[]`, `{}` lẫn ký tự khác, kiểm tra mọi ngoặc có được đóng đúng loại và đúng thứ tự không. Ví dụ `"([]{})"` hợp lệ; `"(]"`, `"(()"`, `"())"`, `"}{"` không hợp lệ. Đây là bài stack kinh điển trong phỏng vấn.

**Lời giải**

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

- O(n) thời gian, O(n) bộ nhớ trong trường hợp xấu nhất (toàn ngoặc mở).
- Ba nhánh trả về `false` ứng với ba kiểu sai khác nhau, nên khi phỏng vấn hãy nói rõ từng nhánh bắt lỗi gì.
- Nếu chỉ có **một** loại ngoặc thì không cần stack: một biến đếm `depth` là đủ (gặp `(` thì tăng, gặp `)` thì giảm, âm là sai).

Mình đã chạy lời giải với 8 chuỗi ở trên.
::::


## Ghi nhớ

- [ ] Mảng đọc phần tử thứ `i` O(1) vì tính thẳng địa chỉ; linked list O(n) vì phải duyệt.
- [ ] Chèn/xoá linked list chỉ O(1) khi đã có node; xoá cuối trên singly list vẫn O(n).
- [ ] Nhờ cache locality, `ArrayList` thường thắng `LinkedList` dù cùng Big-O.
- [ ] Java: mặc định `ArrayList`, stack (LIFO) và queue (FIFO) dùng `ArrayDeque`; mảng luôn nằm trên heap.
- [ ] Duyệt code AI viết theo checklist ở mục 5: tìm `get(i)` trong vòng lặp, `remove(0)` làm hàng đợi, và đòi số đo trên dữ liệu cỡ thật.

Tham khảo (kiểm tháng 11/2026): [Javadoc `ArrayDeque` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html), [Javadoc `LinkedList`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html), [Javadoc `Stack`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Stack.html), [Python tutorial: dùng list làm queue](https://docs.python.org/3/tutorial/datastructures.html#using-lists-as-queues).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| contiguous memory | /kənˈtɪɡjuəs/ | bộ nhớ liền kề | "Arrays store elements in contiguous memory, so index access is constant time." |
| LIFO / FIFO | /ˈlaɪfoʊ/ /ˈfaɪfoʊ/ | vào sau ra trước / vào trước ra trước | "A stack is LIFO, while a queue is FIFO." |
| push / pop / peek | /pʊʃ/ /pɑːp/ /piːk/ | đẩy vào / lấy ra / xem đỉnh | "Peek returns the top element without removing it." |
| enqueue / dequeue | /ɛnˈkjuː/ /diːˈkjuː/ | thêm vào hàng đợi / lấy khỏi hàng đợi | "We enqueue at the tail and dequeue from the head." |
| cache locality | /kæʃ loʊˈkæləti/ | tính cục bộ bộ nhớ đệm | "ArrayList usually wins because of better cache locality." |
| doubly linked list | /ˈdʌbli lɪŋkt lɪst/ | danh sách liên kết đôi | "A doubly linked list lets me remove a node in constant time once I have it." |
| sentinel node | /ˈsɛntɪnəl noʊd/ | node giả canh hai đầu danh sách | "With sentinel head and tail nodes, insert and delete never need a null check." |
| balanced brackets | /ˈbælənst ˈbrækɪts/ | dãy ngoặc hợp lệ | "Checking balanced brackets is a classic stack problem." |
