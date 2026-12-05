---
title: "Race condition, volatile và deadlock: ba lỗi khi nhiều thread dùng chung dữ liệu"
description: "Vì sao số đếm lệch, cờ dừng không có tác dụng và request treo khi các thread dùng chung trạng thái; cách nghĩ để chọn atomic, lock, volatile hay database; cách review code đồng thời do AI viết."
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
```mermaid
flowchart LR
  R["Mất cập nhật"] --> R2["atomic, lock, DB"]
  V["Đọc giá trị cũ"] --> V2["volatile, lock"]
  D["Chờ nhau mãi"] --> D2["khoá theo thứ tự"]
```

- Nhiều thread dùng chung dữ liệu sinh ba lỗi: mất cập nhật, đọc giá trị cũ, chờ nhau mãi.
- `count++` là ba bước đọc-cộng-ghi; 4 thread × 1 triệu lần chỉ ra ~1,25 triệu.
- Sửa race: biến "kiểm tra rồi làm" thành một bước không ai chen vào được.
- `volatile` bảo đảm nhìn thấy, **không** bảo đảm nguyên tử.
- Lock trong JVM không bảo vệ gì giữa nhiều instance; invariant dùng chung phải giữ ở database.

**Đọc tiếp nếu:** service của bạn có biến dùng chung giữa các request, hoặc bạn sắp duyệt code AI viết có `synchronized`, `volatile` hay `Atomic`.
:::

::::sheet
### Race condition là gì
`count++` là ba bước **đọc, cộng, ghi**. Hai thread cùng đọc 10, cùng ghi 11 là mất một lượt: 4 thread × 1 triệu lần chỉ ra khoảng 1,25 triệu.

- **Read-modify-write**: `count++`, `balance -= amount`
- **Check-then-act**: `if (stock > 0) stock--`
- Giữa lúc kiểm tra và lúc làm, thread khác đã đổi
- Kết quả phụ thuộc thứ tự xen kẽ, mỗi lần chạy một số

### Ba cách sửa
Chọn theo số biến cần bảo vệ và mức contention. Tốt nhất là **không chia sẻ trạng thái**.

| Công cụ | Hợp khi |
| --- | --- |
| `synchronized`, lock | nhiều biến, check-then-act |
| `AtomicInteger` (CAS) | một biến |
| `LongAdder` | rất nhiều thread cùng cộng |
| Lock, constraint ở database | nhiều instance |

### Visibility và volatile
Không đồng bộ, thread ghi mà thread khác có thể **không bao giờ thấy**: JIT được biến vòng lặp thành `while (true)`. **`volatile`** bảo đảm nhìn thấy, không bảo đảm nguyên tử.

```java
static volatile boolean running = true;
// worker
while (running) { spins++; }
// main
running = false;   // worker dừng nhờ volatile
```

### Happens-before
Thread B chỉ chắc thấy ghi của A khi có quan hệ **happens-before**. Nhờ bắc cầu, ghi biến thường trước một ghi `volatile` cũng được thấy.

- `unlock` happens-before `lock` sau trên cùng monitor
- Ghi `volatile` happens-before đọc sau đó
- Trước `t.start()` thấy được trong `t`
- Việc của `t` thấy được sau `t.join()`

### Deadlock
Các thread giữ lock và chờ lock của nhau theo **vòng tròn**. Cần đủ bốn điều kiện Coffman; phá một là hết.

```mermaid
flowchart TD
  C["Thread checkout"] -->|giữ| O(("ORDERS"))
  R["Thread restock"] -->|giữ| I(("INVENTORY"))
  C -.->|chờ| I
  R -.->|chờ| O
```

### Ghi nhớ
- Một trạng thái chỉ được bảo vệ bởi đúng một lock.
- Khoá theo thứ tự cố định, ví dụ id tăng dần.
- `tryLock` có timeout, backoff ngẫu nhiên tránh livelock.
- `jstack` in "Found one Java-level deadlock".
### Điểm phỏng vấn
- Vì sao `count++` không an toàn? → Ba bước đọc-cộng-ghi, thread xen vào giữa.
- `volatile` có thay `synchronized` được không? → Không: chỉ nhìn thấy, không nguyên tử.
- Tránh deadlock thế nào? → Khoá theo thứ tự cố định hoặc `tryLock` timeout.
### Lỗi thường gặp
- Tách `get()` và `decrementAndGet()`: từng bước atomic, cả cụm thì không.
- Trộn `synchronized` và `ReentrantLock` cho cùng một trạng thái.
- Dùng lock trong JVM để giữ invariant giữa nhiều instance.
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

## 1. Vấn đề

Flash sale còn 100 sản phẩm, 10.000 request mua cùng lúc trên 16 thread. Cuối ngày hệ thống ghi **bán 114, kho còn -14**. Không có exception nào, mọi test một luồng vẫn xanh.

## 2. Ý chính

Một dòng code trông như một bước, thực ra là nhiều bước. Thread khác chen vào giữa thì kết quả sai. Go, Node.js hay database cũng gặp y hệt.

### 2.1 Ba lỗi trông thế nào?

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| **Race condition** (tranh chấp dữ liệu) | số đếm lệch, bán quá kho | đọc-sửa-ghi hoặc kiểm-tra-rồi-làm bị chen ngang |
| **Visibility** (không thấy thay đổi) | đã tắt cờ dừng mà worker vẫn chạy | thiếu quan hệ **happens-before**, JIT và CPU giữ bản cũ |
| **Deadlock** (khoá chết) | CPU gần 0 mà request treo | hai thread giữ lock và chờ lock của nhau |

### 2.2 Chọn công cụ nào?

Chọn công cụ yếu nhất mà đủ: không chia sẻ → atomic → lock → database.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Không chia sẻ (biến riêng từng thread, object immutable) | luôn thử trước | |
| `AtomicInteger` (CAS: compare-and-swap) | một biến: counter, cờ | cần đổi hai biến cùng lúc |
| `LongAdder` | rất nhiều thread cùng cộng (metrics) | cần "còn hàng thì trừ" |
| Lock (`synchronized`, `ReentrantLock`) | nhiều biến, check-then-act | đang gọi I/O hoặc HTTP |
| `volatile` | cờ chỉ một thread ghi | counter: chỉ bảo đảm nhìn thấy, không nguyên tử |
| Database (`UPDATE ... WHERE stock > 0`) | chạy nhiều instance | |

### 2.3 Tránh deadlock thế nào?

- **Một trạng thái, một lock**, ở mọi chỗ đọc lẫn ghi.
- **Khoá theo thứ tự cố định**, ví dụ id nhỏ trước. Không còn vòng chờ.
- Hoặc `tryLock` có timeout: không đủ lock thì nhả hết, chờ ngẫu nhiên rồi thử lại.
- `jstack <pid>` tự in dòng `Found one Java-level deadlock`.

## 3. Trong Java

Mỗi lỗi có một công cụ chuẩn.

```java
// 4 thread, mỗi thread 1.000.000 lần
unsafeCount++;                // 1252965 (mỗi lần chạy một số khác)
atomic.incrementAndGet();     // 4000000

// check-then-act: một lock bao cả cụm
synchronized boolean buy() {
    if (left == 0) return false;
    left--;                   // 10.000 request, 16 thread: sold=100
    return true;
}

static volatile boolean running = true;   // thiếu volatile: worker có thể chạy mãi

// hai lock: luôn khoá id nhỏ trước
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* chuyển tiền */ } }
```

Ngôn ngữ khác: Go có `sync.Mutex`, `sync/atomic`, `go test -race`; C# có `lock`, `Interlocked`.

::::deep[Vì sao thiếu `volatile` thì vòng lặp chạy mãi]
Không có `volatile`, JIT được phép kéo phép đọc `running` ra ngoài vòng lặp, biến nó thành `while (true)`. **Java Memory Model** chỉ bảo đảm thread B thấy ghi của A khi có quan hệ **happens-before**. Ba quan hệ hay dùng:

- `unlock` happens-before lần `lock` sau trên cùng monitor.
- Ghi `volatile` happens-before mọi lần đọc sau của biến đó.
- Mọi thứ trước `t.start()` thấy được trong `t`; mọi thứ `t` làm thấy được sau `t.join()`.

Quan hệ này bắc cầu: ghi `config` rồi ghi `volatile ready = true`, thread nào thấy `ready == true` cũng thấy `config` mới. Double-checked locking cho singleton cần `volatile` vì cùng lý do.
::::

::::deep[Nhiều instance: lock trong JVM không còn tác dụng]
`synchronized` chỉ lock trong một process; hai pod là hai lock riêng. Invariant dùng chung phải giữ ở database:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;  -- 0 dòng: hết hàng
```

Deadlock ở database (hai transaction khoá row ngược thứ tự) thì DB tự phát hiện và huỷ một bên. Cách phòng giống hệt: cập nhật row theo thứ tự cố định. Xem [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking).
::::

## 4. Làm việc với AI

**Giao cho AI:** viết test song song (16 thread, `CountDownLatch`), tóm tắt thread dump dài.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi trạng thái dùng chung chỉ một lock hoặc một atomic bảo vệ.
- [ ] Không có `get()` rồi `decrementAndGet()` tách rời: từng bước atomic, cả cụm thì không.
- [ ] `volatile` chỉ nằm trên cờ, không nằm trên counter.
- [ ] Hai lock trở lên thì thứ tự cố định; không gọi I/O khi đang giữ lock.
- [ ] Chạy nhiều instance thì invariant nằm ở database, và có test song song làm bằng chứng.

## 5. Bài tập

### Bài 1: Duyệt hàm `buy()` AI viết

AI viết hàm này và ghi "thread-safe vì dùng `AtomicInteger`". Tìm lỗi, nêu test chứng minh, sửa.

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
Lỗi: tách `get()` và `decrementAndGet()`. Từng bước atomic, cả cụm check-then-act thì không. Test: 10.000 request trên 16 thread, kết quả `sold=114 left=-14`.

Sửa bằng vòng CAS (hoặc `synchronized` như ở mục 3):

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

Chạy nhiều instance thì trừ kho bằng câu `UPDATE ... WHERE stock > 0` rồi kiểm số dòng bị ảnh hưởng.
::::

### Bài 2: Đọc một sự cố

Sau deploy, checkout timeout. CPU 3%, thread `BLOCKED` từ 4 lên 180 trong 10 phút. Hai thread dump cách 5 giây giống hệt nhau, cùng có `Found one Java-level deadlock:`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Deadlock**: hai dump giống hệt (không tiến triển) và JVM đã tự báo. Lock contention nặng thì các dump khác nhau, request vẫn chậm chạp đi qua.
- 15 phút: lưu thread dump làm bằng chứng, rollback bản deploy hoặc restart để cứu traffic.
- Sửa gốc: đọc dump xem thread nào giữ lock nào, ở dòng code nào. Tìm chỗ lấy hai lock ngược thứ tự trong diff vừa deploy, đổi sang thứ tự cố định.
::::

## Tóm tắt

- `count++` là ba bước đọc-cộng-ghi; thread chen vào giữa là mất cập nhật.
- Sửa race: gộp "kiểm tra rồi làm" thành một bước bằng atomic, lock, hoặc `UPDATE` có điều kiện.
- `volatile` bảo đảm nhìn thấy, không bảo đảm nguyên tử.
- Tránh deadlock: khoá theo thứ tự cố định, hoặc `tryLock` có timeout.
- Lock trong JVM không bảo vệ gì giữa nhiều instance.

Đọc thêm: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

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
