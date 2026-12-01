---
title: "Stack và Queue khác nhau thế nào, và vì sao nên dùng ArrayDeque trong Java?"
level: junior
access: free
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
  why: "`ArrayDeque` nhanh nhờ mảng vòng và không khoá. `Stack` kế thừa `Vector` nên mọi method đều `synchronized`, còn `LinkedList` tốn một node cho mỗi phần tử."
---

## Trả lời ngắn

**Stack là LIFO** (vào sau ra trước), **queue là FIFO** (vào trước ra trước). Trong Java cả hai nên dùng **`ArrayDeque`**: nhanh hơn `Stack` (mọi method `synchronized`) và hơn `LinkedList` nhờ **mảng vòng**.

```mermaid
flowchart TD
  X["java.util.Stack<br/>kế thừa Vector"] -->|"thay bằng"| D["ArrayDeque<br/>mảng vòng"]
  D -->|"push / pop ở đầu"| S["Stack LIFO<br/>undo, DFS, ngoặc"]
  D -->|"offer cuối, poll đầu"| Q["Queue FIFO<br/>BFS, job, buffer"]
```

**3 ý phải nói:**

1. **Stack LIFO** (call stack, undo, DFS, kiểm tra ngoặc); **queue FIFO** (BFS, hàng đợi job, buffer).
2. Cả hai dùng **`ArrayDeque`**, không dùng **`Stack`** hay **`LinkedList`**.
3. **`offer`/`poll`/`peek`** trả giá trị đặc biệt, **`add`/`remove`/`element`** ném exception; queue từ hai stack: **O(1) khấu hao**.

## 1. Dùng `ArrayDeque` làm stack và queue thế nào?

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();          // 2

Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2);
queue.poll();         // 1
```

## 2. API của Queue có hai bộ, khác gì?

| Nhóm | Ném exception | Trả giá trị đặc biệt |
|---|---|---|
| Thêm | `add` | `offer` → `false` |
| Lấy và xoá | `remove` | `poll` → `null` |
| Xem đầu | `element` | `peek` → `null` |

- **Queue có giới hạn** (bounded): dùng `offer`, vì "đầy" là tình huống bình thường, không phải lỗi.
- **`ArrayDeque` cấm `null`**, chính vì `poll` dùng `null` để báo rỗng.

## 3. Vì sao không dùng `java.util.Stack`?

- Kế thừa `Vector`: **mọi method có khoá** dù chỉ một thread dùng.
- Lộ ra `get(i)`, `add(index, e)`, **phá tính LIFO**.
- Javadoc của chính `Stack` khuyên dùng `Deque`.

## 4. Làm queue bằng hai stack thế nào?

- Stack `in` để push, stack `out` để pop.
- `out` rỗng thì **đổ toàn bộ `in` sang `out`** (đảo thứ tự).
- Mỗi phần tử bị chuyển đúng một lần: mỗi thao tác **O(1) khấu hao**, worst case một lần O(n).

## Câu hỏi nối tiếp

- **Ví dụ thật?** Stack cho parser biểu thức, undo; queue cho BFS, retry job, rate limiting theo cửa sổ.
- **Queue cho nhiều thread?** `BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`), không dùng `ArrayDeque`.
- **Bẫy:** "`add` và `offer` như nhau." Trên queue bounded, `add` ném `IllegalStateException` khi đầy, `offer` trả `false`.
