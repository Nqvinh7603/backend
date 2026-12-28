---
title: "Stack và Queue khác nhau thế nào, và vì sao nên dùng ArrayDeque trong Java?"
level: junior
access: pro
order: 140
subtopic: choose-collection
tags: [collections, stack, queue]
posts: [cau-truc-du-lieu, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, tree-traversal-dfs-bfs-bst]
quiz:
  question: "Cần một stack trong code Java mới, chỉ dùng trong một thread. Chọn gì?"
  options:
    - "`java.util.Stack`, vì tên đúng với mục đích"
    - "`LinkedList`, vì thêm/xoá đầu O(1) và nhẹ nhất"
    - "`PriorityQueue`, vì phần tử mới luôn nằm ở đầu"
    - "`ArrayDeque` với `push`/`pop`, dựa trên mảng vòng"
  answer: 3
  why: "`ArrayDeque` nhanh nhờ mảng vòng và không lock. `Stack` kế thừa `Vector` nên mọi method đều `synchronized`, còn `LinkedList` tốn một node cho mỗi phần tử."
  wrong:
    - "`Stack` kế thừa `Vector` nên mọi method đều `synchronized`, tốn khoá vô ích khi chỉ có một thread."
    - "Thêm/xoá đầu đúng là O(1), nhưng mỗi phần tử tốn một object node riêng, nên nặng và chậm hơn mảng vòng."
    - "`PriorityQueue` đưa phần tử nhỏ nhất lên đầu, không phải phần tử mới nhất, nên không phải LIFO."
---

## Trả lời ngắn

Stack lấy ra phần tử vào sau cùng (LIFO), queue lấy ra phần tử vào đầu tiên (FIFO). Trong Java, `ArrayDeque` làm được cả hai.

```mermaid
flowchart TD
  X["java.util.Stack<br/>kế thừa Vector"] -->|"thay bằng"| D["ArrayDeque<br/>mảng vòng"]
  D -->|"push / pop ở đầu"| S["Stack LIFO<br/>undo, DFS, ngoặc"]
  D -->|"offer cuối, poll đầu"| Q["Queue FIFO<br/>BFS, job, buffer"]
```

**3 ý phải nói:**

1. Stack: undo, DFS, kiểm tra ngoặc.
2. Queue: BFS, hàng đợi job.
3. Tránh `Stack` và `LinkedList`.

## 1. Dùng `ArrayDeque` làm stack và queue

Hai biến dưới đây đều là `ArrayDeque`. Chỉ có kiểu khai báo và method gọi là khác:

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2); stack.pop();     // 2
Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2); queue.poll();  // 1
```

Kiểm tra ngoặc `([)]` là bài hay gặp cho stack: gặp ngoặc mở thì `push`, gặp ngoặc đóng thì `pop` ra so. Tới dấu `)`, đỉnh stack đang là `[`, vậy là chuỗi sai.

## 2. Method ném exception và method trả `null`

Mỗi thao tác của `Queue` có hai method, khác nhau ở lúc không làm được:

| Thao tác | Ném exception | Trả giá trị đặc biệt |
|---|---|---|
| Thêm | `add` | `offer` (false) |
| Lấy ra | `remove` | `poll` (null) |
| Xem đầu | `element` | `peek` (null) |

Vòng lặp xử lý job thường dùng `poll`, vì hết việc là chuyện bình thường. Riêng `pop` của stack thì ném `NoSuchElementException` khi rỗng.

## 3. Vì sao không dùng `Stack` và `LinkedList`

`java.util.Stack` có từ Java 1.0, kế thừa `Vector` nên `push`, `pop` nào cũng qua khoá, dù chỉ một thread dùng. Nó còn cho gọi `get(i)`, `add(i, x)`, tức là chèn được vào giữa stack.

`LinkedList` cũng thêm và xoá đầu O(1), nhưng mỗi phần tử tốn thêm một object node. `ArrayDeque` để phần tử trong một mảng vòng, đầy thì giãn, nên nhẹ và nhanh hơn. `PriorityQueue` thì luôn đưa phần tử nhỏ nhất ra trước, dùng cho việc khác.

## Câu hỏi nối tiếp

- **`ArrayDeque` có cho `null` không?** Không, vì `poll` dùng `null` để báo rỗng.
- **Làm queue bằng hai stack thế nào?** Đẩy vào A, lấy ra từ B; B rỗng thì đổ hết A sang. Chi phí O(1) khấu hao.
- **Bẫy:** Thấy tên `Stack` rồi chọn luôn là mất điểm, chính Javadoc của nó khuyên dùng `Deque`. Nhiều thread dùng chung thì `ArrayDeque` cũng không an toàn.
