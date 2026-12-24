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
    - "`CompletableFuture<List<Order>>`, Java tự flatten"
    - "Lỗi biên dịch vì `thenApply` không nhận hàm trả future"
    - "`List<Order>`, vì `thenApply` chờ future bên trong xong"
    - "`CompletableFuture<CompletableFuture<List<Order>>>`"
  answer: 3
  why: "`thenApply` là map nên bọc nguyên giá trị trả về, kể cả khi đó là một future. Muốn ra `CompletableFuture<List<Order>>` thì dùng `thenCompose`, tức flatMap."
  wrong:
    - "`thenApply` không flatten: hàm trả gì thì nó bọc nguyên cái đó. Flatten là việc của `thenCompose`."
    - "`thenApply` nhận hàm trả về kiểu nào cũng được, future cũng chỉ là một giá trị. Code vẫn biên dịch."
    - "`thenApply` không chờ gì cả và luôn trả về một `CompletableFuture`, không bao giờ là giá trị trần."
---

## Trả lời ngắn

**`Future`** chỉ lấy kết quả bằng cách **chặn ở `get()`**. **`CompletableFuture`** cho **nối bước, gộp kết quả, xử lý lỗi** mà không chặn thread.

```mermaid
flowchart TD
  A["supplyAsync<br/>lấy user"] -->|"thenCompose: hàm trả CF"| B["Gọi service đơn hàng"]
  B -->|"thenApply: hàm trả giá trị"| C["Map sang DTO"]
  C -->|"exceptionally"| D["Giá trị dự phòng"]
  C --> E["join: kết quả cuối"]
```

**3 ý phải nói:**

1. `thenApply` là map, `thenCompose` là flatMap.
2. Không truyền executor thì chạy trên common pool.
3. `join()` bọc lỗi trong `CompletionException`.

## 1. Khác nhau ở đâu?

Giống đặt bánh: `Future` là đứng chờ ở quầy tới khi có bánh; `CompletableFuture` là để lại số điện thoại, bánh xong thì tự gói, giao và báo bạn.

```java
CompletableFuture.supplyAsync(() -> loadUser(id), pool)
    .thenApply(User::email)               // biến đổi kết quả
    .exceptionally(e -> "unknown")        // lỗi thì giá trị mặc định
    .thenAccept(this::send);
```

## 2. `thenApply` và `thenCompose` khác gì?

| Method | Hàm trả về | Kết quả |
|---|---|---|
| `thenApply` | giá trị `U` | `CF<U>` |
| `thenApply` với hàm trả CF | `CF<U>` | `CF<CF<U>>`, lồng nhau |
| `thenCompose` | `CF<U>` | `CF<U>`, phẳng |

## 3. Không truyền executor thì chạy ở đâu?

Trên `ForkJoinPool.commonPool()`, dùng chung cả ứng dụng. Việc I/O (gọi API, database) phải truyền executor riêng, nếu không sẽ làm nghẽn pool chung.

## Câu hỏi nối tiếp

- **Gộp nhiều future?** `allOf` chờ tất cả, `anyOf` lấy cái xong trước.
- **Bản `...Async` khác gì?** Callback chạy trên executor thay vì thread vừa hoàn thành bước trước.
- **Bẫy:** "`getUser(id).thenApply(u -> getOrders(u))` ra `CF<List<Order>>`." Nó ra `CF<CF<List<Order>>>`; phải dùng `thenCompose`.
