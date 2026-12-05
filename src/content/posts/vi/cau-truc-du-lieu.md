---
title: "Cấu trúc dữ liệu tuyến tính: Array, Linked List, Stack và Queue"
description: "Vì sao cùng một vòng lặp mà chạy 3 ms hay 5 giây: chi phí từng thao tác của array, linked list, stack và queue trên đường đi thật của code, cách chọn, và cách duyệt code AI viết dùng sai cấu trúc."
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

## 1. Vấn đề

Batch job duyệt 100.000 đơn bằng `for (int i = 0; i < orders.size(); i++) orders.get(i)` chạy vài mili giây. Đổi `ArrayList` sang `LinkedList` "cho chèn nhanh", job lên **khoảng 5 giây**. Hàng đợi viết bằng `ArrayList.remove(0)` lấy hết 100.000 job mất ~370 ms; `ArrayDeque.poll()` dưới 2 ms.

## 2. Ý chính

**Mảng** (array) đặt phần tử ở các ô **liền kề**: ô thứ `i` ở `base + i * size`, tới thẳng, và CPU nạp sẵn cả cache line 64 byte. **Danh sách liên kết** (linked list) rải node khắp heap: tới phần tử thứ `i` phải đi qua `i` node, mỗi bước có thể là một cache miss (~100 ns, đọc L1 ~1 ns).

| Thao tác | Mảng động | Linked list | Stack, queue |
| --- | --- | --- | --- |
| Đọc phần tử thứ `i` | O(1) | O(n) | không có |
| Thêm, xoá ở cuối | O(1) amortized | O(1) nếu có `tail` | O(1) |
| Thêm, xoá ở đầu | O(n), dịch cả mảng | O(1) | O(1) |
| Chèn giữa | O(n) | O(1) khi đã có node, tìm node O(n) | không có |
| Duyệt hết | tuần tự, rất nhanh | nhảy con trỏ, chậm hơn nhiều lần | pop đến khi rỗng |

### 2.1 Chọn cấu trúc nào?

Liệt kê thao tác trên đường đi nóng, chọn cấu trúc làm rẻ thao tác chạy nhiều nhất. Big-O hoà thì mảng thắng nhờ cache.

| Cấu trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ArrayList` | mặc định: đọc theo index, thêm cuối, duyệt | thêm, xoá ở đầu liên tục |
| `ArrayDeque` | stack, queue, hai đầu | cần `get(i)`; nhiều thread dùng chung |
| `ArrayBlockingQueue` | producer/consumer nhiều thread, có giới hạn | một thread |
| `LinkedList` | hiếm: chèn, xoá tại chỗ qua `ListIterator` | gần như mọi trường hợp khác |
| `LinkedHashMap` | LRU cache (linked list đôi + hash) | |

## 3. Trong Java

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

Không dùng `java.util.Stack` hay `Vector` trong code mới. Ngôn ngữ khác: `list.pop(0)` của Python dịch cả mảng, dùng `collections.deque`; slice của Go, `List<T>` của C# cũng là mảng động.

## 4. Làm việc với AI

**Giao cho AI:** benchmark JMH với dữ liệu cỡ production, test biên (rỗng, một phần tử, chèn đầu, xoá cuối) cho cấu trúc tự viết, đọc profiler.

**Tự kiểm trong code AI viết:**

- [ ] Không có `get(i)` trong vòng lặp trên `LinkedList` hay trên `List` không rõ implementation.
- [ ] Không dùng `ArrayList.remove(0)` hay `add(0, x)` làm hàng đợi.
- [ ] Queue nhiều thread dùng chung là `BlockingQueue`; queue có giới hạn xử lý khi `offer` trả `false`.
- [ ] Lời "nhanh hơn" có kèm số đo trên dữ liệu cỡ thật.

## 5. Bài tập

### Bài 1: Duyệt hàm `isBalanced`

AI ghi "O(n), xử lý mọi trường hợp, đã test với `([]{})` và `(]`". Tìm lỗi, nêu test chứng minh, sửa.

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
Dòng cuối trả `true` mà không kiểm stack còn ngoặc mở. `"(()"` và `"((("` đều được coi là hợp lệ. Hai test AI nêu đều làm stack rỗng nên không bắt được.

Test: `assertFalse(isBalanced("(()"))`. Bộ đủ ba kiểu sai: đóng mà chưa mở `"())"`, sai loại `"(]"`, còn ngoặc mở `"(()"`, cộng chuỗi rỗng ra `true`.

Sửa: `return stack.isEmpty();`.
::::

### Bài 2: Đọc một sự cố

Endpoint xuất báo cáo có p99 60 ms suốt nửa năm. Một khách lớn nhập 150.000 dòng; p99 lên 9 giây, một core CPU 100%, log không lỗi. Profiler: 94% thời gian ở `java.util.LinkedList.node(int)`, gọi từ `ReportService.render`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- `render` duyệt `for (int i...) rows.get(i)` trên `LinkedList`. `node(int)` là phần `get` đi tới phần tử: O(n) mỗi lần, cả vòng O(n²), khoảng 5,6 tỉ bước với 150.000 dòng.
- 15 phút: giới hạn số dòng mỗi lần xuất hoặc chuyển export lớn sang job nền.
- Sửa gốc: for-each (O(n) với mọi `List`), đổi nơi tạo list sang `ArrayList`. Thêm test hiệu năng với 200.000 dòng.
::::

## Tóm tắt

- Mảng đọc phần tử thứ `i` O(1); linked list O(n) vì phải duyệt.
- Chèn/xoá linked list chỉ O(1) khi đã có node.
- Nhờ cache, `ArrayList` thường thắng `LinkedList` dù cùng Big-O.
- Java: mặc định `ArrayList`; stack và queue dùng `ArrayDeque`; nhiều thread dùng `BlockingQueue`.
- Tìm `get(i)` trong vòng lặp và `remove(0)` làm hàng đợi khi duyệt code.

Đọc thêm: [List, Set, Map](/posts/java-collections-list-set-map).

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
