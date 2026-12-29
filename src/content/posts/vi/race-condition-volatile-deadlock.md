---
title: "Race condition, volatile và deadlock: ba lỗi khi nhiều thread dùng chung dữ liệu"
description: "Kho còn 100 món, bán ra 114, không có lỗi nào trong log. Hai thread đã chen nhau ở giữa một câu if. Xem lúc nào sửa bằng lock, atomic hay database, rồi tới cờ dừng không ai thấy và hai thread chờ nhau mãi."
date: 2026-11-17
area: concurrency
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [race-condition, synchronized, atomic, volatile, happens-before, deadlock]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · **2. Race condition, volatile, deadlock** · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
Kiểm tra rồi mới làm là hai bước, và thread khác có thể chen vào giữa. Gộp chúng thành một bước bằng lock hoặc atomic, còn khi chạy nhiều instance thì để database giữ điều kiện. `volatile` chỉ giúp thread khác thấy giá trị mới, và cần hai khoá trở lên thì mọi nơi phải khoá theo cùng một thứ tự.
:::

::::sheet
### Race condition là gì
**Race condition** là lỗi mà kết quả phụ thuộc vào thread nào chạy trước. `count++` gồm ba bước đọc, cộng, ghi, nên hai thread cùng đọc 10 sẽ cùng ghi 11.

- Read-modify-write: `count++`, `balance -= amount`
- Check-then-act: `if (stock > 0) stock--`
- Thread khác có thể đổi dữ liệu giữa hai bước
- 4 thread × 1 triệu lần chỉ ra khoảng 1,25 triệu

### Chọn cách sửa race condition
Tốt nhất là bỏ biến dùng chung. Nếu không được, chọn theo số biến cần bảo vệ và số thread.

| Công cụ | Hợp khi |
| --- | --- |
| `synchronized`, lock | nhiều biến, check-then-act |
| `AtomicInteger` (CAS) | một biến |
| `LongAdder` | rất nhiều thread cùng cộng |
| Lock, constraint ở database | nhiều instance |

### volatile và visibility giữa các thread
Không đồng bộ thì một thread có thể không bao giờ thấy giá trị thread khác vừa ghi. **`volatile`** bảo đảm thấy giá trị mới, nhưng `count++` vẫn không nguyên tử.

```java
static volatile boolean running = true;
// worker
while (running) { spins++; }
// main
running = false;   // worker dừng nhờ volatile
```

### Happens-before trong Java
Thread B chỉ chắc chắn thấy giá trị A ghi khi giữa hai bên có quan hệ **happens-before**.

- `unlock` happens-before lần `lock` sau trên cùng monitor
- Ghi `volatile` happens-before lần đọc sau đó
- Thread `t` thấy mọi thứ ghi trước `t.start()`
- Sau `t.join()` thấy mọi thứ `t` đã ghi

### Deadlock và bốn điều kiện Coffman
**Deadlock** xảy ra khi các thread giữ lock và chờ lock của nhau theo vòng tròn. Phá một trong bốn điều kiện Coffman là tránh được.

```mermaid
flowchart TD
  C["Thread checkout"] -->|giữ| O(("ORDERS"))
  R["Thread restock"] -->|giữ| I(("INVENTORY"))
  C -.->|chờ| I
  R -.->|chờ| O
```

### Ghi nhớ
- Mỗi trạng thái dùng chung được bảo vệ bằng đúng một lock.
- Mọi nơi khoá theo cùng thứ tự, ví dụ id tăng dần.
- `tryLock` cần có timeout và backoff ngẫu nhiên để tránh livelock.
- `jstack` in "Found one Java-level deadlock".
### Điểm phỏng vấn
- Vì sao `count++` không an toàn? → Vì nó gồm ba bước, thread khác có thể xen vào giữa.
- `volatile` có thay `synchronized` được không? → Không, nó chỉ bảo đảm thấy giá trị mới, không gộp các bước.
- Tránh deadlock thế nào? → Khoá theo thứ tự cố định hoặc dùng `tryLock` có timeout.
### Lỗi thường gặp
- Gọi `get()` rồi `decrementAndGet()`, hai bước này gộp lại không nguyên tử.
- Dùng cả `synchronized` và `ReentrantLock` cho cùng một trạng thái.
- Dùng lock trong JVM để bảo vệ dữ liệu chung của nhiều instance.
::::

::::lab
**Nhiệm vụ:** Cho 16 thread cùng chuyển tiền trong bộ nhớ ở MiniWallet (Phase 0, package `miniwallet.core.race`), thấy tổng tiền lệch, sửa bằng khoá từng tài khoản theo thứ tự id, rồi tự gây deadlock.

**Tự viết:** `ConcurrentTransferService.transfer` ba kiểu khoá, `RaceDemo`, `RaceTest` · **Được nhờ agent:** sinh giao dịch ngẫu nhiên.

1. Mở 10 tài khoản, mỗi cái 1.000.000 VND; viết `transfer(fromId, toId, amount)` không khoá (mode `NONE`).
2. Viết `RaceDemo <mode>`: 16 thread, mỗi thread chuyển 1 VND 50.000 lần giữa hai tài khoản ngẫu nhiên; in tổng trước, sau.
3. Chạy `NONE` hai lần: tổng lệch, mỗi lần một khác.
4. Thêm mode `ID_ORDER`: `synchronized` trên cả hai `Account`, id nhỏ khoá trước; tổng phải đúng.
5. Viết `RaceTest`: 8 thread, nửa A→B, nửa B→A, `assertEquals` tổng 200.000 VND.

### Kết quả phải thấy
```text
NONE before: 10000000.00 VND
NONE after:  10000864.00 VND  (800,000 ok, 0 rejected, 176 ms)
NONE after:  10006344.00 VND  (800,000 ok, 0 rejected, 155 ms)
ID_ORDER after:  10000000.00 VND  (800,000 ok, 0 rejected, 205 ms)
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Thêm mode `SENDER_FIRST`: lock người gửi, `Thread.yield()`, rồi lock người nhận. Chương trình đứng hẳn sau 15 giao dịch; `jstack <pid>` in `Found one Java-level deadlock:`, `"pool-1-thread-7"` chờ `Account` mà `"pool-1-thread-8"` giữ, và ngược lại.

### Agent hỏi lại bạn
- `Money` immutable mà tổng vẫn lệch: bước nào trong `debit` không atomic?
- Đánh dấu `balance` là `volatile` có sửa được race này không?
- Khoá theo id có còn đủ khi chạy hai instance service?
::::

Flash sale mở lúc trưa, kho còn 100 món. 10.000 request tới gần như cùng lúc, 16 thread chia nhau làm. Tối xem lại thì hệ thống đã bán 114 món, kho ghi -14. Log sạch, test xanh hết.

Đoạn trừ kho đọc rất xuôi: còn hàng thì trừ đi một, hết thì trả `false`. Chạy một mình thì nó luôn đúng.

## Race condition khi nhiều thread cùng trừ kho

Kho còn 1. Thread A xem, thấy còn. Trước khi A kịp trừ, thread B cũng xem, cũng thấy còn. Cả hai cùng trừ, và kho thành -1. Lỗi mà kết quả tuỳ vào ai chạy trước như vậy gọi là race condition.

Ngay cả một dòng `count++` cũng bị lỗi này. Máy đọc giá trị ra, cộng một, rồi ghi lại, ba bước. Hai thread cùng đọc 10 thì cùng ghi 11, mất một lượt.

```java
// 4 thread, mỗi thread 1.000.000 lần
unsafeCount++;                // 1252965 (mỗi lần chạy một số khác)
atomic.incrementAndGet();     // 4000000
```

Gần ba triệu lượt cộng biến mất mà không có lỗi nào. Test chạy một thread thì không bao giờ thấy, nên code có biến dùng chung cần một test cho nhiều thread chạy cùng lúc.

## Sửa race condition bằng synchronized và AtomicInteger

Muốn hết lỗi thì bước kiểm tra và bước trừ phải thành một. Cách dễ hiểu nhất là khoá. Thread nào vào `synchronized` trước thì làm trọn cả hai bước, thread khác đứng ngoài chờ:

```java
synchronized boolean buy() {
    if (left == 0) return false;
    left--;                   // 10.000 request, 16 thread: sold=100
    return true;
}
```

Mọi chỗ đụng tới `left`, kể cả chỗ chỉ đọc, phải dùng chung cái khoá này. Sót một chỗ thì race condition vẫn còn. Và đừng gọi HTTP hay query database trong lúc giữ khoá, vì mọi thread cần khoá này sẽ phải đợi theo.

Chỉ có một con số thì `AtomicInteger` gọn hơn, từng thao tác của nó là một bước trọn vẹn. Để ý chữ "từng": gọi `get()` rồi `decrementAndGet()` vẫn là hai bước, Bài 1 ở dưới sẽ cho thấy.

Trước khi chọn giữa hai thứ đó, mình xem có bỏ được biến dùng chung không. Mỗi request giữ dữ liệu của riêng nó thì không còn race condition.

## Sửa race condition giữa nhiều instance bằng câu UPDATE

`synchronized` chỉ khoá trong một process. Chạy hai pod là có hai khoá riêng, khoá ở pod này không chặn được thread ở pod kia, và kho lại âm. Số lượng hàng vốn nằm trong database, nên để database giữ điều kiện:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;  -- 0 dòng: hết hàng
```

Kiểm tra và trừ nằm trong một câu lệnh, database tự khoá dòng đó. Câu lệnh sửa được 0 dòng nghĩa là hết hàng. Backend ngày nay gần như lúc nào cũng chạy nhiều instance, nên với tồn kho, số dư hay lượt dùng mã giảm giá mình đi thẳng tới cách này. Khi cần tính toán nhiều hơn một câu `UPDATE` thì đọc tiếp [optimistic hay pessimistic locking](https://steelreed.com/posts/optimistic-va-pessimistic-locking/).

## Dùng volatile để thread khác thấy giá trị mới

Lỗi thứ hai là một thread không thấy giá trị mà thread khác vừa ghi. Ví dụ một thread đặt `running = false`, worker đang lặp `while (running)` thì chạy tiếp, có khi chạy mãi.

```java
static volatile boolean running = true;   // thiếu volatile: worker có thể chạy mãi
```

Khi biên dịch vòng lặp, JIT thấy trong đó không ai sửa `running`, nên nó được phép đọc một lần rồi nhớ luôn. Java chỉ hứa thread này thấy cái thread kia ghi khi giữa hai bên có một quan hệ gọi là happens-before. Ghi rồi đọc một biến `volatile` tạo ra quan hệ đó. Nhả khoá rồi có người lấy lại đúng khoá ấy cũng vậy, nên dữ liệu đã nằm trong `synchronized` thì không cần thêm `volatile`.

`volatile` không gộp các bước lại. `count++` trên biến `volatile` vẫn mất lượt. Mình chỉ dùng nó cho cờ bật tắt có một thread ghi.

## Tránh deadlock bằng cách khoá theo cùng thứ tự

Chuyển tiền phải giữ khoá của cả hai bên. An chuyển cho Bình: khoá An, rồi khoá Bình. Cùng lúc Bình chuyển cho An: khoá Bình, rồi khoá An. Mỗi bên giữ một khoá và chờ khoá kia, không bên nào nhả. Đó là deadlock: request treo mà CPU gần bằng 0.

Cách chữa là mọi nơi khoá theo cùng một thứ tự, ví dụ id nhỏ trước:

```java
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* chuyển tiền */ } }
```

Không sắp được thứ tự thì dùng `ReentrantLock` với `tryLock` có thời hạn: chờ quá lâu thì nhả hết rồi thử lại sau. Database cũng gặp deadlock khi hai transaction sửa các dòng ngược thứ tự, nhưng nó tự phát hiện và huỷ một bên.

Nghi deadlock thì chạy `jstack <pid>`. JVM tự tìm giùm và in `Found one Java-level deadlock`, kèm tên từng thread và dòng code.

## Bài tập

### Bài 1: Sửa hàm dùng AtomicInteger mà vẫn bán quá tồn kho

AI viết hàm này và ghi "thread-safe vì dùng `AtomicInteger`". Nó vẫn bán lố. Viết test chỉ ra điều đó, rồi sửa mà không dùng `synchronized`.

```java
boolean buy() {
    if (left.get() > 0) {
        sleepQuietly();               // giả lập chút xử lý giữa check và act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

::::deep[Lời giải Bài 1]
`get()` là một bước, `decrementAndGet()` là một bước, và giữa chúng có chỗ cho thread khác chen vào. Test cho 16 thread gọi 10.000 lần với kho 100, kết quả là `sold=114 left=-14`. Đây chính là code của chuyện đầu bài.

Sửa bằng `compareAndSet`: chỉ ghi giá trị mới nếu giá trị hiện tại vẫn là số mình vừa đọc. Có người chen vào thì nó trả `false`, và mình đọc lại từ đầu.

```java
boolean buy() {
    while (true) {
        int current = left.get();
        if (current == 0) return false;
        if (left.compareAndSet(current, current - 1)) return true;
    }
}
// sold=100 left=0
```

Chạy nhiều instance thì vẫn phải dùng câu `UPDATE ... WHERE stock > 0` và xem số dòng đã sửa.
::::

### Bài 2: Đọc thread dump khi checkout treo sau deploy

Vừa deploy xong, checkout timeout. CPU 3%, số thread `BLOCKED` từ 4 lên 180 trong 10 phút. Hai thread dump cách nhau 5 giây giống hệt nhau, và cả hai có dòng `Found one Java-level deadlock:`. Làm sao biết đây không chỉ là tranh khoá nặng, 15 phút đầu bạn làm gì, và tìm chỗ sửa ở đâu?

::::deep[Lời giải Bài 2]
Tranh khoá nặng thì hai dump phải khác nhau, vì vẫn có thread lấy được khoá, chỉ là chậm. Ở đây sau 5 giây không thread nào chạy tiếp, và JVM đã báo rõ là có deadlock.

Lưu hai dump lại trước, rồi rollback. Deadlock không tự hết, và khởi động lại là mất bằng chứng. Phần lớn trong 180 thread kia chỉ đang chờ khoá mà hai thread đầu giữ.

Trong dump, đọc phần deadlock để biết thread nào giữ khoá nào, ở dòng nào. Đối chiếu với diff vừa deploy, tìm chỗ lấy hai khoá theo thứ tự ngược với chỗ cũ, rồi đưa về cùng một thứ tự.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| race condition | /reɪs kənˈdɪʃən/ | tranh chấp dữ liệu | "The lost updates were caused by a race condition on a shared counter." |
| atomic | /əˈtɒmɪk/ | nguyên tử, không chia cắt | "`count++` isn't atomic; it's a read, an add and a write." |
| visibility | /ˌvɪzəˈbɪləti/ | khả năng nhìn thấy thay đổi | "Without `volatile`, there's no visibility guarantee between threads." |
| happens-before | /ˈhæpənz bɪˈfɔːr/ | quan hệ xảy ra trước | "Unlocking a monitor happens-before every subsequent lock on it." |
| deadlock | /ˈdɛdlɒk/ | khoá chết | "Two threads acquired the same locks in opposite order and deadlocked." |
| livelock | /ˈlaɪvlɒk/ | các thread liên tục nhường nhau mà không tiến triển | "We added random backoff to the retry loop to avoid livelock." |
| contention | /kənˈtɛnʃən/ | tranh chấp tài nguyên | "Lock contention went up as soon as we added more threads." |
| thread dump | /θrɛd dʌmp/ | ảnh chụp trạng thái mọi thread | "I'd take two or three thread dumps a few seconds apart." |
