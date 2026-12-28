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

Muốn kết quả của `Future` thì thread phải đứng chờ ở `get()`. `CompletableFuture` cho nối bước, gộp kết quả, xử lý lỗi mà không chặn thread.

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

## 1. Nối các bước bất đồng bộ bằng `CompletableFuture`

Với `Future`, bạn submit `loadUser` rồi gọi `get()`, và thread gọi nằm im tới khi database trả lời. Với `CompletableFuture`, bạn khai trước các bước tiếp theo rồi đi làm việc khác:

```java
CompletableFuture.supplyAsync(() -> loadUser(id), pool)
    .thenApply(User::email)               // biến đổi kết quả
    .exceptionally(e -> "unknown")        // lỗi thì giá trị mặc định
    .thenAccept(this::showEmail);
```

`loadUser` ném lỗi thì `thenApply` bị bỏ qua và `exceptionally` trả `"unknown"`, nên bước cuối luôn có chuỗi để hiện.

## 2. Khi nào dùng `thenApply`, khi nào dùng `thenCompose`

`User::email` trả một `String`, dùng `thenApply` là đủ. Bước sau gọi `getOrders(u)` thì khác, vì nó trả `CompletableFuture<List<Order>>`. `thenApply` bọc nguyên cái đó lại thành `CompletableFuture<CompletableFuture<List<Order>>>`, phải gỡ hai lần mới tới danh sách đơn.

`thenCompose` gỡ sẵn lớp trong và cho ra `CompletableFuture<List<Order>>`. Nhìn kiểu trả về của hàm mà chọn: giá trị thường thì `thenApply`, future thì `thenCompose`.

## 3. `thenApplyAsync` và thread chạy callback

`thenApply` chạy luôn trên thread vừa xong bước trước, hoặc trên thread đang gọi nếu bước trước đã xong từ lâu. Đổi kiểu, lấy một field thì vậy là được. Callback nặng hoặc có I/O thì dùng `thenApplyAsync(fn, pool)` để đẩy sang pool của bạn.

Quên tham số `pool` là việc rơi vào `ForkJoinPool.commonPool()`, nơi cả ứng dụng dùng chung và chỉ có số thread xấp xỉ số core. Vài lời gọi API chậm là đủ làm nghẽn parallel stream ở chỗ khác.

## Câu hỏi nối tiếp

- **Gộp nhiều future thế nào?** `allOf` chờ tất cả, `anyOf` lấy cái xong trước.
- **`get()` và `join()` khác gì?** `get()` ném checked exception, lỗi nằm trong `ExecutionException`; `join()` ném unchecked.
- **Bẫy:** Gọi `join()` ngay sau từng `supplyAsync` thì các việc lại chạy lần lượt. Tạo hết future trước, rồi mới `join`.
