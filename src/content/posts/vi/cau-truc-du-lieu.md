---
title: "Cấu trúc dữ liệu tuyến tính: Array, Linked List, Stack và Queue"
description: "Đổi ArrayList sang LinkedList cho chèn nhanh, vòng lặp qua 100.000 đơn từ vài mili giây lên hơn 4 giây. Xem dữ liệu nằm trong bộ nhớ thế nào để hiểu array, linked list, stack, queue và chọn đúng cái mình cần."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [array, linked-list, stack, queue, cache-locality]
coverIcon: "lucide:binary"
---

> Cụm bài **Cấu trúc dữ liệu**: **1. Array, Linked List, Stack, Queue** · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
Array đặt các phần tử liền nhau nên tới thẳng được bất cứ vị trí nào, linked list nối từng mẩu rời nên phải lần theo từng cái. Trong Java, danh sách cứ dùng `ArrayList`, hàng đợi và ngăn xếp dùng `ArrayDeque`. Duyệt code thì để ý `get(i)` trên `LinkedList` và `remove(0)` trên `ArrayList`.
:::

::::sheet
### Array: các phần tử nằm liền nhau trong bộ nhớ
Mảng lưu các phần tử cùng kiểu trong những ô nhớ liền nhau. Địa chỉ phần tử `i` tính được ngay bằng `base + i * size`, nên đọc theo index là O(1).

| | Mảng tĩnh | Mảng động |
| --- | --- | --- |
| Kích thước | Cố định sau khi tạo | Tự tăng khi đầy |
| Java | `int[]`, `String[]` | `ArrayList<E>` |
| Khi đầy | Không đổi được | Tạo mảng lớn hơn, copy sang |

### Linked list: các node nối nhau bằng tham chiếu
Mỗi **node** giữ dữ liệu và tham chiếu `next` tới node kế tiếp. Khi đã có node thì chèn hoặc xoá là O(1), nhưng đi tới node đó là O(n).

```mermaid
flowchart LR
  H(["head"]) --> A["10"]
  A --> B["20"]
  B --> C["30"]
```

### So sánh ArrayList và LinkedList
CPU đọc bộ nhớ theo **cache line** 64 byte, nên phần tử kế tiếp của mảng thường đã có trong cache. Node của linked list nằm rải rác nên hay cache miss.

| | ArrayList | LinkedList |
| --- | --- | --- |
| Đọc theo index | O(1) | O(n) |
| Chèn/xoá ở đầu | O(n) | O(1) |
| Bộ nhớ mỗi phần tử | 4 byte | ~24 byte |

### Doubly linked list và node sentinel
**Sentinel** là node giả luôn có ở hai đầu, nên `prev` và `next` của node thật không bao giờ `null`. Khi chèn phải gán đủ bốn tham chiếu.

```java
Node pred = succ.prev;
node.prev = pred;
node.next = succ;
pred.next = node;
succ.prev = node; // hay bị quên
```

### Stack (LIFO) và queue (FIFO)
Stack lấy ra phần tử vào sau cùng (LIFO). Queue lấy ra phần tử vào trước nhất (FIFO). Thêm và lấy đều là O(1).

- Stack dùng cho call stack, undo, kiểm tra ngoặc, DFS.
- Queue dùng cho BFS, hàng đợi job, thread pool.
- Trong Java, dùng `ArrayDeque` cho cả hai.
- `poll` và `peek` trả `null` khi rỗng, không ném exception.

### Ghi nhớ
- Danh sách dùng `ArrayList`, stack và queue dùng `ArrayDeque`.
- Mảng trong Java luôn là object trên heap.
- Xoá node cuối của singly linked list là O(n), kể cả có `tail`.
- Stack và queue không đọc được phần tử theo index.
### Điểm phỏng vấn
- Vì sao đọc mảng O(1), linked list O(n)? → Mảng tính ra địa chỉ, linked list phải đi qua từng node.
- Làm queue bằng hai stack thế nào? → Khi `out` rỗng thì đổ hết `in` sang, amortized O(1).
- Vì sao duyệt mảng nhanh hơn dù cùng O(n)? → Đọc cache L1 mất ~1 ns, cache miss mất ~100 ns.
### Lỗi thường gặp
- Chọn `LinkedList` để chèn giữa, dù `ArrayList` thường nhanh hơn.
- Quên `succ.prev = node` khi chèn, nên duyệt ngược bị sai.
- Nghĩ mảng Java nằm trên stack như mảng cục bộ trong C.
::::

Job cuối ngày đi qua 100.000 đơn, mỗi vòng `for` gọi `orders.get(i)`. `orders` là `ArrayList`, chạy hết vài mili giây. Có người nghe nói `LinkedList` chèn nhanh hơn nên đổi sang. Kết quả vẫn đúng, nhưng riêng việc đi qua danh sách mất hơn 4 giây (đo trên JDK 25, máy khác sẽ ra số khác).

## Array và linked list lưu dữ liệu trong bộ nhớ thế nào

**Array tính ra địa chỉ rồi đọc thẳng phần tử bất kỳ. Linked list phải đi qua từng node mới tới nơi.**

| | `ArrayList` | `LinkedList` |
| --- | --- | --- |
| Cách lưu | Array (mảng): các ô nhớ sát nhau, đánh số. Đầy thì chép sang array lớn hơn | Mỗi phần tử nằm một nơi, kèm địa chỉ phần tử kế tiếp, gọi là node. Nối cả hai chiều |
| Lấy phần tử thứ 500 | Đọc thẳng ô đó | Đi qua 499 phần tử, hoặc từ đầu kia nếu gần hơn |
| Chi phí `get(i)` | O(1): danh sách dài thêm cũng không chậm đi | O(n): dài gấp đôi thì lâu gấp đôi. Gọi trong vòng lặp n lần thành O(n²) |

Vòng lặp kia lần nào cũng đi lại từ một đầu: 100.000 lần, trung bình 25.000 bước, tổng cộng 2,5 tỉ bước. Cách tính có trong [bài về Big-O](https://steelreed.com/posts/thuat-toan-co-ban/).

Viết `for (Order o : orders)` thì `LinkedList` cũng xong trong vài mili giây, vì vòng lặp nhớ mình đang ở node nào. Trừ khi cần số thứ tự, cứ viết kiểu này.

## Chi phí chèn phần tử vào LinkedList và ArrayList

**Linked list chỉ chèn O(1) khi bạn đã giữ sẵn node ở chỗ đó. Đi tới node vẫn là O(n).**

| Chèn vào giữa | Việc phải làm | Chi phí |
| --- | --- | --- |
| `LinkedList` | Đi tới node, rồi sửa vài địa chỉ | O(n) để đi, O(1) để chèn |
| `ArrayList` | Đẩy các phần tử phía sau lùi một ô | O(n) |

Trên máy thật, dời phần tử của array lại nhanh hơn. CPU đọc luôn 64 byte liền nhau, nên ô kế tiếp thường đã có sẵn, mất chừng 1 nano giây. Node nằm rải rác, mỗi bước có thể phải chờ khoảng 100.

Vì vậy mình dùng `ArrayList` gần như mọi lúc. Chỗ cần tới `LinkedList` rất hiếm.

## Dùng ArrayDeque làm queue và stack trong Java

**Lấy phần tử ở đầu hoặc cuối thì dùng `ArrayDeque`. Nó làm được cả queue (hàng đợi) lẫn stack (ngăn xếp).**

```java
Queue<Job> jobs = new ArrayDeque<>();        // hàng đợi
jobs.offer(job);                             // thêm vào cuối
Job next = jobs.poll();                      // lấy ở đầu, null nếu rỗng

Deque<String> stack = new ArrayDeque<>();    // ngăn xếp
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"
```

Lấy hết 100.000 việc từ đầu danh sách:

| Cách | Mỗi lần lấy | Tổng thời gian |
| --- | --- | --- |
| `ArrayList.remove(0)` | Cả phần còn lại dồn lên một ô | Khoảng 360 mili giây |
| `ArrayDeque.poll()` | Dời dấu ghi vị trí đầu hàng | Chưa tới 1 mili giây |

- Queue: vào trước ra trước. Stack: vào sau ra trước, như nút hoàn tác.
- Đừng dùng class `Stack` cũ của Java trong code mới.
- `ArrayDeque` không có `get(i)`.
- `ArrayDeque` không an toàn khi nhiều thread dùng chung. Một bên đưa việc, một bên lấy thì dùng `ArrayBlockingQueue`, có giới hạn số việc chờ nên không phình ra mãi.

Còn phân vân thì xem thao tác nào chạy nhiều nhất:

```mermaid
flowchart LR
  Q{"Thao tác chạy nhiều nhất"} -->|"lấy theo index, duyệt"| A["ArrayList"]
  Q -->|"thêm, lấy ở một hay hai đầu"| D["ArrayDeque"]
  Q -->|"chèn, xoá tại node đang giữ"| L["linked list (hiếm)"]
```

## Bài tập

### Bài 1: Tìm lỗi trong hàm kiểm tra ngoặc `isBalanced`

Hàm này kiểm tra dấu ngoặc có đóng mở đúng không: gặp ngoặc mở thì cất vào stack, gặp ngoặc đóng thì lấy cái trên cùng ra so. AI ghi "O(n), xử lý mọi trường hợp, đã test với `([]{})` và `(]`". Tìm trường hợp nó bỏ sót, viết test, rồi sửa.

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
Đi hết chuỗi là nó trả `true`, không xem trong stack còn ngoặc mở nào không. `"(()"` và `"((("` đều được coi là hợp lệ. Hai test AI nêu không chạm tới trường hợp này.

Test: `assertFalse(isBalanced("(()"))`. Viết cho đủ thì có ba kiểu sai: đóng mà chưa mở `"())"`, sai loại `"(]"`, mở mà không đóng `"(()"`. Thêm chuỗi rỗng, phải ra `true`.

Sửa dòng cuối thành `return stack.isEmpty();`.
::::

### Bài 2: Tìm nguyên nhân trang báo cáo chậm từ profiler

Trang xuất báo cáo nửa năm nay đều nhanh, 99% request xong trong 60 mili giây. Một khách lớn nhập vào 150.000 dòng, con số đó lên 9 giây, một nhân CPU chạy 100%, log không có lỗi. Công cụ đo (profiler) cho thấy 94% thời gian nằm ở `java.util.LinkedList.node(int)`, được gọi từ `ReportService.render`. Bạn đọc được gì từ đó, làm gì ngay, và sửa lâu dài ra sao?

::::deep[Lời giải Bài 2]
`node(int)` là đoạn code bên trong `get(i)`, nó lần từng node tới vị trí `i`. Vậy `render` đang lặp bằng `rows.get(i)` trên một `LinkedList`. Với 150.000 dòng là khoảng 5,6 tỉ bước. Nửa năm trước không ai thấy vì khách nào cũng ít dòng.

Làm ngay được là giới hạn số dòng mỗi lần xuất, hoặc chuyển những báo cáo lớn sang chạy nền.

Sửa gốc: đổi sang for-each, và tạo `rows` bằng `ArrayList`. Thêm một test với 200.000 dòng để lần sau biết trước khách.
::::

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
