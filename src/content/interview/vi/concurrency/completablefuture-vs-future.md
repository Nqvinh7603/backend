---
title: "Future và CompletableFuture khác nhau thế nào? thenApply, thenCompose và thenApplyAsync dùng khi nào?"
level: mid
access: pro
order: 410
subtopic: async-virtual-threads
tags: [completablefuture, async]
posts: [completablefuture-va-lap-trinh-bat-dong-bo, executorservice-va-virtual-thread]
related: [completablefuture-parallel-calls-timeout, executorservice-thread-pool-basics, java-virtual-threads]
quiz:
  question: "`getUser(id)` trả `CompletableFuture<User>`, `getOrders(u)` cũng trả `CompletableFuture<List<Order>>`. Viết `getUser(id).thenApply(u -> getOrders(u))` thì ra kiểu gì?"
  options:
    - "`CompletableFuture<List<Order>>`, Java tự làm phẳng"
    - "Lỗi biên dịch vì `thenApply` không nhận hàm trả future"
    - "`List<Order>`, vì `thenApply` chờ future bên trong xong"
    - "`CompletableFuture<CompletableFuture<List<Order>>>`"
  answer: 3
  why: "`thenApply` là map nên bọc nguyên giá trị trả về, kể cả khi đó là một future. Muốn ra `CompletableFuture<List<Order>>` thì dùng `thenCompose`, tức flatMap."
---

## Trả lời ngắn

**`Future`** chỉ cho lấy kết quả bằng cách **chặn ở `get()`**; **`CompletableFuture`** (CF) cho **nối bước, gộp kết quả, xử lý lỗi và timeout** mà không chặn thread. **`thenApply` là map**, **`thenCompose` là flatMap**, bản **`...Async`** đẩy callback sang executor.

```mermaid
flowchart TD
  A["supplyAsync<br/>lấy user"] -->|"thenCompose: hàm trả CF"| B["Gọi service đơn hàng"]
  B -->|"thenApply: hàm trả giá trị"| C["Map sang DTO"]
  C -->|"exceptionally"| D["Giá trị dự phòng"]
  C --> E["join: kết quả cuối"]
```

**3 ý phải nói:**

1. **`Future`** chỉ có `get()` **chặn thread**; **CF** nối bước, gộp (`allOf`), xử lý lỗi và timeout **không chặn**.
2. **`thenApply` = map** (hàm trả giá trị), **`thenCompose` = flatMap** (hàm trả CF, tránh `CF<CF<U>>`); `...Async` chạy callback trên executor.
3. Không truyền executor thì chạy trên **`ForkJoinPool.commonPool()`**: việc I/O cần **executor riêng**; `join()` ném `CompletionException`, nhớ unwrap.

## 1. Nối các bước thế nào?

```java
CompletableFuture<Order> order = supplyAsync(() -> repo.find(id), ioPool);
CompletableFuture<Invoice> inv = order
    .thenApply(Order::total)                       // map: T -> U
    .thenCompose(total -> billing.charge(total))   // trả CF<Invoice>, không phải CF<CF<..>>
    .orTimeout(2, TimeUnit.SECONDS)
    .exceptionally(ex -> Invoice.failed(ex));
```

## 2. `thenApply`, `thenCompose`, `thenApplyAsync` khác gì?

| Method | Hàm trả về | Callback chạy trên |
|---|---|---|
| `thenApply` | giá trị `U` | thread hoàn thành bước trước, hoặc thread gọi nếu CF đã xong |
| `thenCompose` | `CompletableFuture<U>` | như `thenApply` |
| `thenApplyAsync` | giá trị `U` | executor truyền vào, mặc định common pool |

## 3. Không truyền executor thì chạy ở đâu?

- `supplyAsync` mặc định dùng **`ForkJoinPool.commonPool()`**, chung cả JVM, khoảng (số core − 1) thread, dành cho **tính toán**.
- **I/O blocking** trong đó làm nghẽn mọi CF và `parallelStream` khác.
- Việc I/O **luôn truyền executor riêng có giới hạn**.

ForkJoinPool dùng **work-stealing**: mỗi worker có deque riêng, worker rảnh lấy việc từ đuôi deque của worker khác; hợp chia nhỏ việc tính toán đệ quy.

## 4. Lỗi được bọc thế nào?

| Cách lấy | Ném | Loại |
|---|---|---|
| `join()` | `CompletionException` | unchecked |
| `get()` | `ExecutionException` | checked |

Cả hai bọc lỗi gốc trong `getCause()`. `exceptionally`/`handle` ở bước sau thường nhận `CompletionException`, nên **unwrap trước khi kiểm tra kiểu lỗi**.

## Câu hỏi nối tiếp

- **Gộp nhiều CF?** `allOf` trả `CF<Void>`, phải `join()` từng CF để lấy kết quả; `anyOf` lấy cái xong đầu tiên.
- **`cancel(true)` có dừng task đang chạy?** Không, nó không interrupt task.
- **Bẫy:** "`thenApplyAsync` luôn tốt hơn." Nó thêm một lần chuyển thread; chỉ dùng khi callback nặng hoặc không được chạy trên thread hiện tại.
