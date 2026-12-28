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

Job cuối ngày đi qua 100.000 đơn bằng một vòng `for`, mỗi vòng gọi `orders.get(i)`. `orders` là một `ArrayList`, chạy hết vài mili giây. Rồi có người đọc được rằng `LinkedList` chèn nhanh hơn, nên đổi một chữ ở chỗ tạo danh sách. Kết quả vẫn đúng, nhưng riêng việc đi qua danh sách đã mất hơn 4 giây (đo trên JDK 25, máy khác sẽ ra số khác).

Hai class đều là danh sách, đều có `get`, `add`, `remove`. Chúng khác ở cách cất dữ liệu.

## Dãy ô liền nhau và những ô rời

Array (mảng) là một dãy ô nhớ nằm sát nhau, giống dãy tủ gửi đồ có đánh số. Cần ô 500 thì tính ra chỗ rồi tới thẳng, dãy có mười ô hay một triệu ô cũng vậy. `ArrayList` giữ một array bên trong, đầy thì nó tạo array lớn hơn và chép sang.

Linked list (danh sách liên kết) thì mỗi phần tử nằm một nơi, kèm địa chỉ của phần tử kế tiếp. Một phần tử cùng địa chỉ đi kèm gọi là node. Muốn tới phần tử 500 phải lần qua 499 cái trước nó. `LinkedList` của Java nối cả hai chiều nên đi được từ đầu nào gần hơn, nhưng vẫn phải đi.

Vòng lặp kia gọi `get(0)`, `get(1)`, `get(2)`… và lần nào cũng đi lại từ một đầu. 100.000 lần, trung bình mỗi lần 25.000 bước, tổng cộng 2,5 tỉ bước.

Người ta ghi chi phí `get` của array là O(1), nghĩa là danh sách dài thêm cũng không chậm đi, còn của linked list là O(n), dài gấp đôi thì lâu gấp đôi. Đặt một việc O(n) vào vòng lặp n lần thì thành O(n²). Cách tính này được giải thích từ đầu trong [bài về Big-O](https://steelreed.com/posts/thuat-toan-co-ban/).

Viết `for (Order o : orders)` thì cả `LinkedList` cũng chạy xong trong vài mili giây, vì vòng lặp nhớ mình đang đứng ở node nào và chỉ bước tiếp. Trừ khi thật sự cần số thứ tự, cứ viết kiểu này.

## Chèn nhanh, sau khi đã tới nơi

Lời khen "linked list chèn O(1)" chỉ kể nửa sau câu chuyện. Đang đứng ở đúng node thì chèn chỉ là sửa vài địa chỉ. Nhưng phải đi tới đó trước, và đoạn đi là O(n).

`ArrayList` chèn vào giữa thì phải đẩy các phần tử phía sau lùi một ô, cũng O(n). Trên máy thật, đẩy như vậy lại nhanh hơn đi. Mỗi lần đọc bộ nhớ, CPU lấy luôn một cụm 64 byte liền nhau, nên đi dọc array thì ô kế tiếp thường đã có sẵn. Node nằm rải rác nên mỗi bước có thể phải chờ khoảng 100 nano giây, trong khi thứ đã có sẵn chỉ mất chừng 1.

Vì vậy mình dùng `ArrayList` gần như mọi lúc. Đọc theo vị trí, thêm vào cuối, đi hết danh sách, nó đều nhanh. Chỗ cần tới `LinkedList` thì rất hiếm.

## Lấy ra ở đầu hàng

Có một việc `ArrayList` làm dở. Giả sử nó giữ 100.000 việc đang chờ, và bạn gọi `jobs.remove(0)` để lấy việc đầu tiên. Mỗi lần như thế, cả phần còn lại dồn lên một ô. Lấy hết mất khoảng 360 mili giây.

Vào trước ra trước, như xếp hàng mua vé, là hàng đợi (queue). Java có `ArrayDeque` cho việc này. Nó cũng dùng array nhưng nhớ đầu hàng đang ở ô nào, lấy một việc chỉ là dời dấu đó đi. Vẫn 100.000 việc, lấy hết chưa tới 1 mili giây. Chính class đó làm luôn được ngăn xếp (stack), vào sau ra trước, như chồng đĩa:

```java
Queue<Job> jobs = new ArrayDeque<>();        // hàng đợi
jobs.offer(job);                             // thêm vào cuối
Job next = jobs.poll();                      // lấy ở đầu, null nếu rỗng

Deque<String> stack = new ArrayDeque<>();    // ngăn xếp
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"
```

Nút hoàn tác trong trình soạn thảo là một stack: việc làm sau cùng được huỷ trước. Java còn một class tên `Stack` từ những bản đầu tiên, code mới không nên dùng.

`ArrayDeque` không có `get(i)`, và không an toàn khi nhiều thread (luồng chạy) dùng chung. Một bên đưa việc, một bên lấy việc thì dùng `ArrayBlockingQueue`, nó có giới hạn số việc chờ nên không phình ra mãi.

Còn phân vân thì xem thao tác nào chạy nhiều nhất:

```mermaid
flowchart LR
  Q{"Thao tác chạy nhiều nhất"} -->|"lấy theo index, duyệt"| A["ArrayList"]
  Q -->|"thêm, lấy ở một hay hai đầu"| D["ArrayDeque"]
  Q -->|"chèn, xoá tại node đang giữ"| L["linked list (hiếm)"]
```

## Bài tập

### Bài 1: Duyệt hàm `isBalanced`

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

### Bài 2: Đọc một sự cố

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
