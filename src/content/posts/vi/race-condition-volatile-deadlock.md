---
title: "Race condition, volatile và deadlock: ba lỗi khi nhiều thread dùng chung dữ liệu"
description: "Vì sao số đếm lệch, cờ dừng không có tác dụng và request treo khi các thread dùng chung trạng thái; cách nghĩ để chọn atomic, lock, volatile hay database; cách review code đồng thời do AI viết."
date: 2026-11-17
area: concurrency
level: mid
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
- Lock trong JVM không bảo vệ gì giữa nhiều instance; bất biến dùng chung phải giữ ở database.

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
Chọn theo số biến cần bảo vệ và mức tranh chấp. Tốt nhất là **không chia sẻ trạng thái**.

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
- Dùng lock trong JVM để giữ bất biến giữa nhiều instance.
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
Thêm mode `SENDER_FIRST`: khoá người gửi, `Thread.yield()`, rồi khoá người nhận. Chương trình đứng hẳn sau 15 giao dịch; `jstack <pid>` in `Found one Java-level deadlock:`, `"pool-1-thread-7"` chờ `Account` mà `"pool-1-thread-8"` giữ, và ngược lại.

### Agent hỏi lại bạn
- `Money` bất biến mà tổng vẫn lệch: bước nào trong `debit` không atomic?
- Đánh dấu `balance` là `volatile` có sửa được race này không?
- Khoá theo id có còn đủ khi chạy hai instance service?
::::

## 1. Vấn đề thật

Flash sale còn 100 sản phẩm, 10.000 request mua cùng lúc trên 16 thread. Cuối ngày hệ thống ghi **bán 114, kho còn -14**. Không có exception nào, mọi test một luồng vẫn xanh.

## 2. Vì sao xảy ra

**Ý chính:** một dòng code trông như một bước, thực ra là nhiều bước; thread khác chen vào giữa thì kết quả sai.

Hình dung biến dùng chung là một tấm bảng trắng. Hai người cùng đọc số 10, cùng xoá, cùng viết 11: mất một lượt cộng.

```mermaid
sequenceDiagram
  participant A as Thread A
  participant M as Biến count
  participant B as Thread B
  A->>M: đọc 10
  B->>M: đọc 10
  A->>M: ghi 11
  B->>M: ghi 11
  Note over M: mất một lượt cộng
```

Lỗi này không riêng Java. Go, C#, Node.js giữa hai `await`, hai transaction trong database đều gặp. Có ba dạng:

| Lỗi | Triệu chứng ngoài đời | Gốc rễ |
| --- | --- | --- |
| **Race condition** (tranh chấp dữ liệu) | số đếm lệch, bán quá kho, mỗi lần chạy ra một số | đọc-sửa-ghi hoặc kiểm-tra-rồi-làm bị chen ngang |
| **Visibility** (không thấy thay đổi) | đã tắt cờ dừng mà worker vẫn chạy | thiếu quan hệ **happens-before**, compiler và CPU giữ bản cũ |
| **Deadlock** (khoá chết) | CPU gần 0 nhưng request treo, thread `BLOCKED` tăng dần | các thread giữ lock và chờ lock của nhau theo vòng tròn |

## 3. Mô hình tư duy

**Ý chính:** với mỗi trạng thái dùng chung, hỏi ai ghi, ai đọc, và bất biến được giữ ở đâu; rồi chọn công cụ yếu nhất mà đủ.

Thứ tự chọn: không chia sẻ trạng thái → atomic → lock → lock hoặc constraint ở **database** khi chạy nhiều instance.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Không chia sẻ (dữ liệu riêng từng thread, object bất biến) | luôn thử trước | |
| Atomic (CAS) | một biến: bộ đếm, cờ | cần đổi hai biến cùng lúc |
| `LongAdder` | rất nhiều thread cùng cộng (metrics) | cần "nếu còn hàng thì trừ" |
| Lock (`synchronized`, `ReentrantLock`) | nhiều biến, check-then-act | đang gọi I/O hoặc HTTP |
| `volatile` | cờ một-người-ghi, công bố object bất biến | bộ đếm |
| Database (`UPDATE ... WHERE stock > 0`) | nhiều instance, nhiều pod | |

Ba quy tắc giữ an toàn:

- Một trạng thái chỉ được bảo vệ bởi **đúng một** lock, ở mọi chỗ đọc lẫn ghi.
- Cần nhiều lock thì lấy theo **một thứ tự cố định**, ví dụ id tăng dần.
- Tốt hơn cả: thiết kế để không phải giữ nhiều lock cùng lúc.

## 4. Trong Java

**Ý chính:** mỗi dạng lỗi có một công cụ chuẩn; phần lớn chỉ cần vài dòng.

```java
// Một biến: CAS thay cho count++
counter.incrementAndGet();

// Nhiều bước check-then-act: một lock bao cả cụm
synchronized boolean buy() {
    if (left == 0) return false;
    left--;
    return true;
}

// Cờ dừng một-người-ghi: volatile để worker thấy
static volatile boolean running = true;

// Hai lock: luôn khoá id nhỏ trước, không thể có vòng chờ
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* chuyển tiền */ } }
```

Ngôn ngữ khác: Go dùng `sync.Mutex`, `sync/atomic` và `go test -race`; C# có `lock`, `Interlocked`, `volatile`; Node.js một luồng nhưng vẫn race giữa hai `await`. Mọi demo dưới đây đã chạy trên JDK 21; [phần 1](/posts/thread-va-concurrency-co-ban) giải thích trạng thái `BLOCKED` và `join()`.

::::deep[Race condition: demo bốn cách đếm, hai dạng race, ba cách sửa]

```java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class RaceCondition {
    static final int THREADS = 4;
    static final int PER_THREAD = 1_000_000;

    static int unsafeCount = 0;

    static int syncCount = 0;
    static synchronized void syncIncrement() { syncCount++; }

    static final AtomicInteger atomicCount = new AtomicInteger();
    static final LongAdder adder = new LongAdder();

    static void runInParallel(Runnable increment) throws InterruptedException {
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            Thread t = new Thread(() -> {
                for (int j = 0; j < PER_THREAD; j++) increment.run();
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
    }

    public static void main(String[] args) throws InterruptedException {
        runInParallel(() -> unsafeCount++);
        runInParallel(RaceCondition::syncIncrement);
        runInParallel(atomicCount::incrementAndGet);
        runInParallel(adder::increment);

        System.out.println("expected     = " + THREADS * PER_THREAD);
        System.out.println("unsafe       = " + unsafeCount);
        System.out.println("synchronized = " + syncCount);
        System.out.println("atomic       = " + atomicCount.get());
        System.out.println("LongAdder    = " + adder.sum());
    }
}
// expected     = 4000000
// unsafe       = 1252965   (mỗi lần chạy ra một số khác)
// synchronized = 4000000
// atomic       = 4000000
// LongAdder    = 4000000
```

Demo mất gần 70% lượt cộng: hai thread cùng đọc 10, cùng ghi 11. **Race condition** là khi kết quả phụ thuộc vào thứ tự xen kẽ của các thread.

| Dạng race | Ví dụ |
| --- | --- |
| **Read-modify-write** (đọc-sửa-ghi) | `count++`, `balance -= amount`, `map.put(k, map.get(k) + 1)` |
| **Check-then-act** (kiểm tra rồi làm) | `if (stock > 0) stock--`, `if (!map.containsKey(k)) map.put(k, v)`, kiểm tra username rồi insert |

| Cách sửa | Cơ chế | Hợp khi |
| --- | --- | --- |
| `synchronized` | Mỗi object có một **monitor**; chỉ một thread vào, thread khác `BLOCKED` | Nhiều biến, check-then-act |
| `AtomicInteger` | **Compare-and-swap (CAS)**: "vẫn là 10 thì ghi 11, không thì thử lại"; không chặn ai | Một biến |
| `LongAdder` | Chia bộ đếm thành nhiều ô, đọc thì cộng tổng | Rất nhiều thread cùng cộng (metrics) |

Lock trong JVM không có tác dụng giữa hai pod, nên khi chạy nhiều instance bất biến phải nằm ở database.

:::pitfall[`synchronized` và `ReentrantLock` không loại trừ lẫn nhau]{level=mid}
`synchronized (account)` dùng monitor ẩn của object; `account.lock.lock()` dùng một `ReentrantLock` riêng. Trộn hai kiểu cho 100.000 lần chuyển giữa 5 tài khoản, tổng tiền từ 5.000 thành 6.051.

Một trạng thái chỉ được bảo vệ bởi **đúng một** lock, và mọi chỗ đọc/ghi đều phải dùng lock ấy.
:::
::::

::::deep[Race ngoài JVM, monitor và so sánh ba cách sửa]
- Bài [Java cơ bản](/posts/java-co-ban) có nhắc `i++` không atomic; demo trên là bản đầy đủ.
- Race không chỉ có trong một JVM: writer xoá cache còn reader chậm nạp lại giá trị cũ cũng là check-then-act, vì cache và database không có giao dịch chung. [Cache-aside và bài toán lệch dữ liệu cache–DB](/posts/cache-aside-va-invalidation) dựng lại từng thứ tự xen kẽ và cách đóng khe hở (xoá sau commit, TTL, version, lease).
- Lambda có side effect chạy với `parallel()` cũng dính read-modify-write: ở [bài Lambda và Stream API](/posts/lambda-va-stream-api), 100.000 phần tử thêm vào một list bên ngoài chỉ còn 21.630.
- Monitor là khoá ngầm gắn với object. `static synchronized` khoá trên `RaceCondition.class`, method thường khoá trên `this`. Khoá **reentrant**: thread đang giữ vào lại được.
- `synchronized` (hoặc `ReentrantLock`) đơn giản, dễ đọc; cái giá là thread chờ nhau khi tranh chấp cao, và giữ lock trong lúc gọi I/O làm cả hệ thống chậm theo.
- `AtomicInteger`/`AtomicLong`/`AtomicReference` lock-free; check-then-act phải viết thành vòng CAS (`compareAndSet`, `updateAndGet`). Không ghép được hai biến atomic thành một thao tác nguyên tử.
- `LongAdder` tốn bộ nhớ hơn và `sum()` không phải snapshot nguyên tử: hợp metrics, rate counter, không hợp "nếu còn hàng thì trừ".
- Các ô của `LongAdder` được đánh dấu `@Contended` để không nằm chung một cache line (khối 64 byte CPU nạp một lần). Chung cache line thì mỗi lần một core ghi, core kia phải nạp lại cả khối: **false sharing**, hai biến không liên quan làm nhau chậm gấp mấy lần. Số đo ở [Bộ nhớ ảo, page cache và JVM](/posts/bo-nho-ao-page-cache-va-jvm); LMAX Disruptor cũng pad các sequence ra cache line riêng vì lý do này.
- Bước đầu tiên của thứ tự chọn: dữ liệu riêng từng thread, hoặc object bất biến. Nên ghi chú rõ "field này được bảo vệ bởi lock nào", kể cả chỗ chỉ đọc.
::::

::::deep[Visibility: demo `while (running)` và bảng happens-before]

```java
public class Visibility {
    static boolean running = true;           // thử thêm volatile

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (running) {
                spins++;                         // không có sync, không I/O
            }
            System.out.println("stopped after " + spins + " spins");
        });
        worker.start();
        Thread.sleep(1000);                      // để JIT kịp biên dịch vòng lặp
        running = false;
        System.out.println("main set running = false");
        worker.join(3000);
        System.out.println("worker alive after 3s? " + worker.isAlive());
        System.exit(0);
    }
}
// Không volatile:  main set running = false
//                  worker alive after 3s? true      <- treo vĩnh viễn
// Có volatile:     main set running = false
//                  stopped after 3673716389 spins
//                  worker alive after 3s? false
```

Không có `volatile`, JIT được phép kéo phép đọc `running` ra ngoài vòng lặp, biến nó thành `while (true)`. **Java Memory Model (JMM)** chỉ bảo đảm thread B thấy ghi của A khi có **happens-before**: mọi thứ A ghi đều thấy được ở B.

| Quy tắc | Ý nghĩa |
| --- | --- |
| Thứ tự trong một thread | Lệnh trước happens-before lệnh sau |
| Monitor | `unlock` happens-before mọi lần `lock` sau trên **cùng** monitor |
| `volatile` | Ghi happens-before mọi lần đọc sau của biến ấy |
| `Thread.start()` | Mọi thứ trước `t.start()` thấy được trong `t` |
| `Thread.join()` | Mọi thứ `t` làm thấy được sau khi `t.join()` trả về |
| Executor, `Future` | Nộp task hb lúc task chạy; task xong hb `future.get()` trả về |
| Bắc cầu | A hb B và B hb C thì A hb C |

Nhờ bắc cầu: A ghi `config = ...` rồi ghi `volatile ready = true`; B thấy `ready == true` thì chắc chắn thấy `config` mới.

:::pitfall[`volatile` bảo đảm nhìn thấy, không bảo đảm nguyên tử]{level=mid}
`volatile int count` vẫn mất lượt cộng, vì đọc-cộng-ghi vẫn là ba bước. Dùng `volatile` cho **cờ một-người-ghi** (`running`, `shutdownRequested`) hoặc công bố reference tới object bất biến; bộ đếm dùng `AtomicXxx` hoặc lock.
:::
::::

::::deep[JIT, CPU cache và double-checked locking]
- JIT là trình biên dịch lúc chạy; nó được coi `running` không đổi trong vòng lặp. CPU cũng có cache và store buffer riêng từng core.
- `volatile` làm hai việc: mọi lần ghi được thread khác thấy ngay, và chặn compiler/CPU sắp xếp lại lệnh qua phép đọc/ghi đó.
- Các class trong `java.util.concurrent` công bố dữ liệu an toàn theo cách "biến thường trước, ghi volatile sau".
- Double-checked locking cho singleton **bắt buộc** `volatile` ở field instance, nếu không thread khác có thể thấy object chưa khởi tạo xong.
::::

::::deep[Deadlock: demo, bốn điều kiện Coffman và cách phát hiện]

```java
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.lang.management.ThreadMXBean;

public class Deadlock {
    static final Object ORDERS = new Object();
    static final Object INVENTORY = new Object();

    static void pause() {
        try { Thread.sleep(50); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread checkout = new Thread(() -> {
            synchronized (ORDERS) {
                pause();
                synchronized (INVENTORY) { System.out.println("checkout done"); }
            }
        }, "checkout");
        Thread restock = new Thread(() -> {
            synchronized (INVENTORY) {
                pause();
                synchronized (ORDERS) { System.out.println("restock done"); }
            }
        }, "restock");
        checkout.setDaemon(true);   // để demo thoát được dù 2 thread kẹt mãi
        restock.setDaemon(true);
        checkout.start();
        restock.start();
        Thread.sleep(500);

        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = mx.findDeadlockedThreads();
        if (ids != null) {
            for (ThreadInfo info : mx.getThreadInfo(ids)) {
                System.out.println(info.getThreadName() + " waits for " + info.getLockName()
                        + " held by " + info.getLockOwnerName());
            }
        }
    }
}
// checkout waits for java.lang.Object@78b66d36 held by restock
// restock waits for java.lang.Object@6f96c77 held by checkout
```

```mermaid
flowchart LR
  C[Thread checkout] -- giữ --> O((ORDERS))
  R[Thread restock] -- giữ --> I((INVENTORY))
  C -. chờ .-> I
  R -. chờ .-> O
```

| Điều kiện Coffman (thiếu một là hết deadlock) | Nghĩa |
| --- | --- |
| **Loại trừ lẫn nhau** | Lock chỉ một người giữ |
| **Giữ và chờ** | Giữ lock này trong khi chờ lock khác |
| **Không cưỡng đoạt** | Không ai giật lock khỏi tay thread khác |
| **Chờ vòng tròn** | A chờ B, B chờ A |

| Công cụ phát hiện | Cho thấy |
| --- | --- |
| `jstack <pid>`, `jcmd <pid> Thread.print` | "Found one Java-level deadlock" kèm thread, lock, dòng code |
| `ThreadMXBean.findDeadlockedThreads()` | Như demo; gắn được vào health check, job giám sát |
| 2–3 thread dump cách nhau vài giây | Deadlock (đứng yên) hay tranh chấp lock nặng (có tiến triển) |
::::

::::deep[Dấu hiệu ngoài đời, deadlock ở database và thread dump của demo]
- Thread dump (`jstack`, `jcmd Thread.print`) tự in "Found one Java-level deadlock" kèm thread, lock và dòng code.
- Dấu hiệu: CPU gần 0 nhưng request treo, số thread `BLOCKED` tăng dần.
- Deadlock ở **database** (hai transaction khoá row theo thứ tự ngược nhau) thì DB tự phát hiện và huỷ một transaction; cách phòng y hệt: cập nhật row theo thứ tự cố định.

```text
Found one Java-level deadlock:
=============================
"checkout":
  waiting to lock monitor 0x00000076a36b50a0 (object 0x0000007010375760, a java.lang.Object),
  which is held by "restock"
"restock":
  waiting to lock monitor 0x00000076a36b5180 (object 0x0000007010375750, a java.lang.Object),
  which is held by "checkout"
...
"checkout":
	at Deadlock.lambda$main$0(Deadlock.java:17)
	- waiting to lock <0x0000007010375760> (a java.lang.Object)
	- locked <0x0000007010375750> (a java.lang.Object)
```
::::

::::deep[Phòng deadlock: lock ordering và `tryLock` có timeout]
Lấy lock theo một thứ tự toàn cục (phá "chờ vòng tròn"), hoặc `tryLock` có timeout rồi nhả hết và thử lại (phá "giữ và chờ").

```java
// Cách 1: luôn khoá theo một thứ tự toàn cục (ở đây là id tăng dần)
static void transferOrdered(Account from, Account to, long amount) {
    Account first = from.id < to.id ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) {
            if (from.balance < amount) return;
            from.balance -= amount;
            to.balance += amount;
        }
    }
}

// Cách 2: tryLock có timeout, không lấy đủ thì nhả hết và thử lại
static boolean transferTryLock(Account from, Account to, long amount) throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (System.nanoTime() < deadline) {
        if (from.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
            try {
                if (to.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
                    try {
                        if (from.balance < amount) return false;
                        from.balance -= amount;
                        to.balance += amount;
                        return true;
                    } finally {
                        to.lock.unlock();
                    }
                }
            } finally {
                from.lock.unlock();
            }
        }
        Thread.sleep(ThreadLocalRandom.current().nextInt(1, 5)); // backoff ngẫu nhiên tránh livelock
    }
    return false;
}
```

Cả hai cách đã chạy 100.000 lần chuyển ngẫu nhiên giữa 5 tài khoản trên 8 thread: không treo, tổng tiền giữ nguyên 5.000 (đầy đủ ở lời giải Bài 2).

:::tradeoff[Khoá theo thứ tự cố định vs `tryLock` có timeout để tránh deadlock]{level=mid}
| | Lock ordering | `tryLock(timeout)` (`ReentrantLock`) |
| --- | --- | --- |
| Được | Đơn giản, không tốn gì lúc chạy, dùng được với `synchronized` | Chịu được thứ tự bất kỳ, báo lỗi thay vì treo vô hạn |
| Mất | Khó khi lock không có thứ tự tự nhiên hoặc nằm trong thư viện | Code dài, `unlock` trong `finally`, nguy cơ **livelock** nên cần backoff ngẫu nhiên |

Tốt hơn cả: thiết kế để không cần giữ nhiều lock cùng lúc.
:::
::::

::::deep[Thiết kế ít lock và lock trong database]
- Lock ordering: mọi chỗ cần nhiều lock đều lấy theo cùng một thứ tự (theo id, theo tên bảng...). Livelock là hai thread cùng nhả rồi cùng thử lại mãi.
- Thiết kế ít lock: gom trạng thái vào một chỗ, giữ lock thật ngắn, không gọi I/O hay callback lạ khi đang giữ lock.
- Bốn điều kiện Coffman áp dụng y hệt cho lock trong database. [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking) chỉ cách phá từng điều kiện với InnoDB: khoá theo thứ tự id, lấy mọi lock trong một câu, bộ phát hiện deadlock.
- `synchronized` chỉ khoá trong một JVM, không bảo vệ dữ liệu dùng chung trong database khi chạy nhiều instance.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code đồng thời trông đúng và qua được test một luồng; phần bạn phải tự kiểm là bất biến, thứ tự khoá và số instance.

**Giao cho AI:** viết test song song (16 thread, `CountDownLatch` làm "phát súng"), sinh giao dịch ngẫu nhiên, tóm tắt thread dump dài thành "thread nào giữ lock nào, chờ lock nào".

**Tự kiểm trong code AI viết:**

- [ ] Mỗi trạng thái dùng chung chỉ một lock hoặc một atomic bảo vệ, ở mọi chỗ đọc lẫn ghi.
- [ ] Không có `get()` rồi `decrementAndGet()` tách rời: từng bước atomic, cả cụm thì không.
- [ ] `volatile` chỉ nằm trên cờ một-người-ghi, không nằm trên bộ đếm.
- [ ] Chỗ nào lấy từ hai lock trở lên thì thứ tự cố định.
- [ ] Không gọi I/O, HTTP hay callback khi đang giữ lock.
- [ ] Chạy nhiều instance thì bất biến nằm ở database, không chỉ ở `synchronized`.
- [ ] Có test song song chứng minh, không chỉ một câu "thread-safe" trong mô tả.

**Prompt mẫu:**

```text
Hàm transfer(from, to, amount) dưới đây chạy trên 8 thread và 2 instance.
1. Liệt kê mọi trạng thái dùng chung và lock nào bảo vệ từng cái.
2. Chỉ ra mọi chỗ check-then-act hoặc read-modify-write chưa nguyên tử.
3. Có thể deadlock không? Nếu có, nêu thứ tự khoá tạo ra vòng chờ.
4. Viết test JUnit 16 thread dùng CountDownLatch, test phải đỏ với code hiện tại.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán, không luyện gõ: duyệt bản AI viết, chọn thiết kế, đọc sự cố.

### Bài 1: Duyệt hàm `buy()` AI viết

AI sinh hàm dưới đây cho flash sale 100 sản phẩm, kèm mô tả "thread-safe vì dùng `AtomicInteger`". Tìm lỗi, nêu cách chứng minh bằng test, rồi sửa.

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

::::deep[Lời giải Bài 1: vòng CAS và synchronized]
Lỗi: dùng `AtomicInteger` nhưng tách `get()` và `decrementAndGet()`. Từng bước atomic, cả cụm check-then-act thì không.

Hai lời giải đúng:

```java
// Lock-free: vòng CAS
boolean buy() {
    while (true) {
        int current = left.get();
        if (current == 0) return false;
        if (left.compareAndSet(current, current - 1)) return true;
    }
}

// Khoá: đơn giản, dễ mở rộng khi cần đổi nhiều field cùng lúc
synchronized boolean buy() {
    if (left == 0) return false;
    left--;
    return true;
}
```

Kết quả chạy thử với 10.000 request trên 16 thread (dùng `CountDownLatch` làm "phát súng" để mọi thread bắt đầu cùng lúc):

```text
naive  sold=114 left=-14
cas    sold=100 left=0
locked sold=100
```

Ghi chú senior: khi app chạy nhiều instance, tồn kho phải trừ ở **database** (`UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0` rồi kiểm tra số dòng bị ảnh hưởng) hoặc Redis `DECR`; lock trong JVM chỉ bảo vệ trong một process.
::::

### Bài 2: Chọn giữa hai thiết kế chuyển tiền

5 tài khoản, mỗi tài khoản 1.000; 100.000 lệnh chuyển ngẫu nhiên trên 8 thread. Yêu cầu: không deadlock, tổng tiền luôn là 5.000. AI đưa hai phương án: **khoá theo thứ tự id** và **`tryLock` có timeout**. Chọn một cho service chạy một instance, giải thích; rồi nói điều gì thay đổi khi chạy hai instance.

::::deep[Lời giải Bài 2: so sánh và chương trình chạy hai phiên bản]
Một instance: chọn **lock ordering** vì đơn giản, không tốn gì lúc chạy; chọn `tryLock` khi lock không có thứ tự tự nhiên hoặc cần báo lỗi thay vì treo (xem tradeoff ở mục 4). Hai instance: cả hai đều vô dụng, chuyển sang transaction database khoá row theo thứ tự id.

```java
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;

public class Transfer {
    static final class Account {
        final long id;
        long balance;
        final ReentrantLock lock = new ReentrantLock();
        Account(long id, long balance) { this.id = id; this.balance = balance; }
    }

    // transferOrdered và transferTryLock: như ở mục 4

    public static void main(String[] args) throws Exception {
        run(false);
        run(true);
    }

    static void run(boolean useTryLock) throws Exception {
        Account[] accounts = new Account[5];
        for (int i = 0; i < accounts.length; i++) accounts[i] = new Account(i, 1_000);

        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 100_000; i++) {
                pool.submit(() -> {
                    var rnd = ThreadLocalRandom.current();
                    Account a = accounts[rnd.nextInt(accounts.length)];
                    Account b = accounts[rnd.nextInt(accounts.length)];
                    if (a == b) return null;
                    if (useTryLock) transferTryLock(a, b, rnd.nextInt(1, 50));
                    else transferOrdered(a, b, rnd.nextInt(1, 50));
                    return null;
                });
            }
        }
        long total = 0;
        for (Account a : accounts) total += a.balance;
        System.out.println((useTryLock ? "tryLock" : "ordered") + " total = " + total + " (expected 5000)");
    }
}
// ordered total = 5000 (expected 5000)
// tryLock total = 5000 (expected 5000)
```

Ba điểm cần để ý:
- Lambda dùng `Callable` (có `return null`) để được phép ném `InterruptedException` của `tryLock`.
- Đọc `balance` sau khi pool đóng là an toàn nhờ happens-before của `close()`/`awaitTermination`.
- **Không** trộn hai phiên bản trên cùng tài khoản trong một lần chạy (xem pitfall về `synchronized` và `ReentrantLock` ở mục 4).

Muốn tự thấy deadlock, đổi `transferOrdered` thành khoá `from` rồi `to` (không sắp thứ tự): chương trình treo và `jstack` báo "Found one Java-level deadlock".
::::

### Bài 3: Đọc một sự cố

Sau đợt deploy, API checkout trả timeout. Dashboard: CPU 3%, số thread `BLOCKED` tăng từ 4 lên 180 trong 10 phút, không có lỗi trong log. Hai thread dump chụp cách nhau 5 giây giống hệt nhau và cùng có dòng `Found one Java-level deadlock:`. Đây là deadlock hay tranh chấp lock nặng? Bạn làm gì trong 15 phút tới, và sửa gốc thế nào?

::::deep[Lời giải Bài 3]
- **Deadlock**: hai dump giống hệt (không tiến triển) và JVM đã tự in dòng báo. Tranh chấp lock nặng thì các dump khác nhau, request vẫn chậm chạp đi qua.
- 15 phút tới: lưu thread dump làm bằng chứng, rollback bản deploy hoặc restart instance để cứu traffic.
- Sửa gốc: đọc hai thread trong dump (ai giữ lock nào, chờ lock nào, dòng code nào). Tìm chỗ lấy hai lock ngược thứ tự trong diff vừa deploy, đổi thành khoá theo thứ tự cố định. Thêm `ThreadMXBean.findDeadlockedThreads()` vào health check để lần sau phát hiện sớm.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `count++` mất lượt cộng; phân biệt read-modify-write và check-then-act.
- [ ] Chọn đúng `synchronized`, `AtomicInteger`, `LongAdder`, hoặc đẩy xuống database khi nhiều instance.
- [ ] Một trạng thái, đúng một lock.
- [ ] Giải thích được vì sao `while (running)` treo khi thiếu `volatile`; kể được 4–5 quan hệ happens-before.
- [ ] Kể được bốn điều kiện Coffman và hai cách phá: lock ordering, `tryLock` + backoff.
- [ ] Đọc thread dump để phân biệt deadlock với tranh chấp lock nặng.
- [ ] Duyệt code đồng thời AI viết theo checklist ở mục 5, đòi test song song làm bằng chứng.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet), checklist theo rủi ro và cổng kiểm tự động cho PR do agent mở.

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
