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

**Stack** là **vào sau ra trước** (LIFO), **queue** là **vào trước ra trước** (FIFO). Trong Java dùng **`ArrayDeque`** cho cả hai.

```mermaid
flowchart TD
  X["java.util.Stack<br/>kế thừa Vector"] -->|"thay bằng"| D["ArrayDeque<br/>mảng vòng"]
  D -->|"push / pop ở đầu"| S["Stack LIFO<br/>undo, DFS, ngoặc"]
  D -->|"offer cuối, poll đầu"| Q["Queue FIFO<br/>BFS, job, buffer"]
```

**3 ý phải nói:**

1. Stack: undo, DFS, kiểm tra ngoặc.
2. Queue: BFS, hàng đợi job.
3. Không dùng `Stack` hay `LinkedList`.

## 1. Dùng `ArrayDeque` thế nào?

Stack giống chồng sách: lấy cuốn trên cùng. Queue giống hàng mua vé: ai đến trước mua trước.

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2); stack.pop();     // 2
Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2); queue.poll();  // 1
```

## 2. API có hai bộ, khác gì?

| Thao tác | Ném exception | Trả giá trị đặc biệt |
|---|---|---|
| Thêm | `add` | `offer` (false) |
| Lấy ra | `remove` | `poll` (null) |
| Xem đầu | `element` | `peek` (null) |

## 3. Vì sao không dùng `java.util.Stack`?

`Stack` kế thừa `Vector`, mọi method đều `synchronized` nên chậm vô ích; `LinkedList` tốn một node cho mỗi phần tử. `ArrayDeque` dùng mảng vòng, nhanh và gọn.

## Câu hỏi nối tiếp

- **`ArrayDeque` cho `null` không?** Không, vì `poll` dùng `null` để báo rỗng.
- **Làm queue bằng hai stack?** Đẩy vào stack A; lấy ra từ stack B, B rỗng thì đổ hết A sang. O(1) khấu hao.
- **Bẫy:** "`Stack` là lựa chọn chuẩn cho stack." Javadoc khuyên dùng `Deque` thay cho nó.
