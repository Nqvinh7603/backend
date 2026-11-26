---
title: "Stack và Queue khác nhau thế nào, và vì sao nên dùng ArrayDeque trong Java?"
level: junior
access: free
order: 30
tags: [collections, stack, queue]
posts: [cau-truc-du-lieu, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, tree-traversal-dfs-bfs-bst]
---

## Trả lời ngắn

Stack là LIFO (vào sau ra trước), dùng cho call stack, undo, duyệt DFS, kiểm tra ngoặc. Queue là FIFO (vào trước ra trước), dùng cho BFS, hàng đợi job, buffer. Trong Java, cả hai nên dùng `ArrayDeque`: nhanh hơn `Stack` (vốn kế thừa `Vector` có `synchronized` ở mọi method) và nhanh hơn `LinkedList` nhờ mảng vòng.

## Giải thích sâu

### API của Queue/Deque

| Nhóm | Ném exception | Trả giá trị đặc biệt |
|---|---|---|
| Thêm | `add` | `offer` → `false` |
| Lấy và xoá | `remove` | `poll` → `null` |
| Xem đầu | `element` | `peek` → `null` |

Với queue có giới hạn (bounded), `offer` là lựa chọn đúng vì "đầy" là tình huống bình thường, không phải lỗi. `ArrayDeque` không cho phép `null`, chính vì `poll` dùng `null` để báo rỗng.

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();          // 2

Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2);
queue.poll();         // 1
```

### Vì sao không dùng Stack

`java.util.Stack` kế thừa `Vector`: mọi method có khoá dù chỉ một thread dùng, và lộ ra cả `get(i)`, `add(index, e)` phá vỡ tính LIFO. Javadoc của chính `Stack` khuyên dùng `Deque`.

### Queue bằng hai stack

Một stack `in` để push, một stack `out` để pop. Khi `out` rỗng, đổ toàn bộ `in` sang `out` (đảo thứ tự). Mỗi phần tử bị chuyển đúng một lần, nên mỗi thao tác amortized O(1), worst case một lần O(n).

## Mẹo trả lời / Câu hỏi nối tiếp

- Cho ví dụ thật: stack cho parser biểu thức, undo; queue cho BFS, retry job, rate limiting theo cửa sổ.
- Hỏi tiếp: queue cho nhiều thread? Dùng `BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`), không dùng `ArrayDeque`.
- **Hiểu lầm thường gặp:** `add` và `offer` như nhau. Trên queue bounded, `add` ném `IllegalStateException` khi đầy, `offer` trả `false`.
