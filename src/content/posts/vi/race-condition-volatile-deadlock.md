---
title: "Concurrency trong Java: race condition, volatile và deadlock"
description: "Vì sao count++ mất lượt cộng, synchronized vs AtomicInteger vs LongAdder, visibility và happens-before với volatile, deadlock: phát hiện bằng thread dump và phòng tránh."
date: 2026-11-17
area: concurrency
level: mid
kind: concept
series: backend-fundamentals
tags: [race-condition, synchronized, atomic, volatile, happens-before, deadlock]
---

> Cụm bài **Thread và concurrency trong Java**: [1. Tạo thread và vòng đời](/posts/thread-va-concurrency-co-ban) · **2. Race condition, volatile, deadlock** · [3. ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)

Khi các thread **dùng chung dữ liệu**, ba lỗi xuất hiện: số đếm bị lệch, thread này không thấy thay đổi của thread kia, và hai thread chờ nhau mãi mãi. Đọc xong, bạn sửa được cả ba và tìm ra deadlock bằng thread dump. Nên đọc [phần 1](/posts/thread-va-concurrency-co-ban) trước, nhất là trạng thái `BLOCKED` và `join()`; mọi demo đã chạy trên JDK 21.

:::summary
- `count++` là ba bước đọc-cộng-ghi; 4 thread × 1 triệu lần chỉ ra ~1,25 triệu.
- Sửa: `synchronized` (nhiều biến, check-then-act), `AtomicInteger` (một biến, CAS), `LongAdder` (rất nhiều thread cùng cộng).
- `volatile` bảo đảm nhìn thấy và thứ tự, **không** bảo đảm nguyên tử; thread B chỉ chắc thấy ghi của A khi có happens-before.
- Deadlock cần đủ bốn điều kiện Coffman; khoá theo thứ tự cố định hoặc `tryLock` có timeout để phá một điều kiện.
- Bẫy số 1: lock trong JVM không bảo vệ gì giữa nhiều instance; bất biến dùng chung phải giữ ở database.

**Hình dung:** biến dùng chung là một tấm bảng trắng; race là hai người cùng đọc số 10, cùng xoá rồi cùng viết 11.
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

## 1. Race condition: khi nhiều thread cùng sửa một biến

**Ý chính:** `count++` không phải một bước mà là đọc, cộng, ghi. Hai thread xen vào giữa nhau thì mất lượt cộng; sửa bằng lock, CAS hoặc bộ đếm chia ô.

::::deep[Demo: bốn cách đếm với 4 thread]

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

::::

Mất gần 70% lượt cộng vì hai thread cùng đọc 10, cùng cộng thành 11, cùng ghi 11. **Race condition** là khi kết quả phụ thuộc vào thứ tự xen kẽ của các thread. (Bài [Java cơ bản](/posts/java-co-ban) có nhắc `i++` không atomic; đây là bản demo đầy đủ.)

Hai dạng race hay gặp:
- **Read-modify-write** (đọc-sửa-ghi): `count++`, `balance -= amount`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act** (kiểm tra rồi làm): `if (stock > 0) stock--`, `if (!map.containsKey(k)) map.put(k, v)`, "kiểm tra username tồn tại rồi insert". Giữa lúc kiểm tra và lúc làm, thread khác đã đổi trạng thái.

Race không chỉ có trong một JVM. Cache và database không có giao dịch chung, nên writer xoá cache còn reader chậm nạp lại giá trị cũ cũng là check-then-act. Bài [Cache-aside và bài toán lệch dữ liệu cache–DB](/posts/cache-aside-va-invalidation) dựng lại từng thứ tự xen kẽ đó và cách đóng khe hở (xoá sau commit, TTL, version, lease).

Cùng lỗi read-modify-write này nấp trong lambda có side effect chạy với `parallel()`: ở [bài Lambda và Stream API](/posts/lambda-va-stream-api), 100.000 phần tử thêm vào một list bên ngoài chỉ còn 21.630.

Ba cách sửa trong demo:

- **`synchronized`**: mỗi object có một **monitor** (khoá ngầm gắn với object). Chỉ một thread được ở trong khối `synchronized` của cùng monitor; thread khác vào trạng thái `BLOCKED`. `static synchronized` khoá trên `RaceCondition.class`, method thường khoá trên `this`. Khoá **reentrant**: thread đang giữ vào lại được.
- **`AtomicInteger`**: dùng lệnh CPU **compare-and-swap (CAS)**: "nếu giá trị vẫn là 10 thì ghi 11, không thì báo thất bại để thử lại". Không chặn thread nào.
- **`LongAdder`**: chia bộ đếm thành nhiều ô, mỗi thread cộng vào ô của mình, đọc thì cộng tổng. Nhanh nhất khi nhiều thread cùng ghi (metrics, rate counter), nhưng `sum()` không phải snapshot nguyên tử.

::::deep[LongAdder, @Contended và false sharing]
Các ô của `LongAdder` được đánh dấu `@Contended` để không nằm chung một cache line (khối 64 byte CPU nạp một lần). Nếu hai ô chung một cache line, mỗi lần một core ghi là core kia phải nạp lại cả khối: đó là **false sharing**, hai biến không liên quan làm nhau chậm gấp mấy lần. Số đo cụ thể ở [Bộ nhớ ảo, page cache và JVM](/posts/bo-nho-ao-page-cache-va-jvm). LMAX Disruptor cũng pad các sequence ra cache line riêng vì lý do này.
::::

:::tradeoff[`synchronized` vs `AtomicInteger` vs `LongAdder` cho trạng thái dùng chung]{level=mid}
- **`synchronized` (hoặc `ReentrantLock`)**: bảo vệ được **nhiều biến cùng lúc** và cả chuỗi check-then-act. Đơn giản, dễ đọc. Cái giá: thread chờ nhau khi tranh chấp cao; giữ lock trong lúc gọi I/O làm cả hệ thống chậm theo.
- **`AtomicInteger`/`AtomicLong`/`AtomicReference`**: lock-free nhờ CAS, rất nhanh cho **một biến**. Check-then-act phải viết thành vòng CAS (`compareAndSet`, `updateAndGet`). Không ghép được hai biến atomic thành một thao tác nguyên tử.
- **`LongAdder`**: nhanh nhất khi rất nhiều thread cùng **cộng**, đổi lại tốn bộ nhớ hơn và đọc tổng không nguyên tử. Hợp cho metrics, không hợp cho "nếu còn hàng thì trừ".

Thứ tự chọn:

1. Không chia sẻ trạng thái (dữ liệu riêng từng thread, hoặc object bất biến).
2. Một biến thì atomic.
3. Nhiều biến hoặc logic phức tạp thì lock.
4. Trạng thái phải đúng giữa nhiều instance thì lock/constraint ở **database**, vì lock trong JVM không có tác dụng giữa hai pod.
:::

:::pitfall[`synchronized` và `ReentrantLock` không loại trừ lẫn nhau]{level=mid}
`synchronized (account)` dùng monitor ẩn của object; `account.lock.lock()` dùng một object `ReentrantLock` riêng. Hai cơ chế không biết gì về nhau, nên nếu hai đường code chuyển tiền dùng hai kiểu khoá, hai thread vẫn sửa `balance` cùng lúc. Khi viết demo, trộn hai kiểu khoá cho 100.000 lần chuyển giữa 5 tài khoản, tổng tiền từ 5.000 thành 6.051.

Một trạng thái chỉ được bảo vệ bởi **đúng một** lock, và mọi chỗ đọc/ghi (kể cả chỉ đọc) đều phải dùng lock ấy. Nên ghi chú rõ "field này được bảo vệ bởi lock nào".
:::

## 2. Visibility, `volatile` và happens-before

**Ý chính:** không có đồng bộ, thread này ghi mà thread kia có thể không bao giờ thấy. `volatile` (hoặc lock) tạo quan hệ happens-before để bảo đảm thấy.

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

Không có `volatile`, JIT (trình biên dịch lúc chạy) được phép coi `running` không đổi trong vòng lặp và kéo phép đọc ra ngoài, biến vòng lặp thành `while (true)`. CPU cũng có cache và store buffer riêng từng core. **Java Memory Model (JMM)** chỉ bảo đảm một thread thấy giá trị thread khác ghi nếu giữa hai hành động có quan hệ **happens-before**. Happens-before ("A xảy ra trước B") nghĩa là mọi thứ A ghi đều thấy được ở B.

Những quan hệ happens-before hay dùng:

| Quy tắc | Ý nghĩa |
| --- | --- |
| Thứ tự trong một thread | Lệnh trước happens-before lệnh sau, trong cùng thread |
| Monitor | `unlock` một monitor happens-before mọi lần `lock` sau đó trên **cùng** monitor |
| `volatile` | Ghi một biến volatile happens-before mọi lần đọc sau đó của biến ấy |
| `Thread.start()` | Mọi thứ trước `t.start()` thấy được trong thread `t` |
| `Thread.join()` | Mọi thứ thread `t` làm thấy được sau khi `t.join()` trả về |
| Executor, `Future` | Nộp task happens-before lúc task chạy; task kết thúc happens-before `future.get()` trả về |
| Bắc cầu | A hb B và B hb C thì A hb C |

Nhờ bắc cầu, `volatile` còn "kéo theo" biến thường: thread A ghi `config = ...` rồi ghi `volatile ready = true`; thread B thấy `ready == true` thì chắc chắn thấy `config` mới. Các class trong `java.util.concurrent` công bố dữ liệu an toàn theo cách này.

:::pitfall[`volatile` bảo đảm nhìn thấy, không bảo đảm nguyên tử]{level=mid}
`volatile` làm hai việc: mọi lần ghi được thread khác thấy ngay, và chặn compiler/CPU sắp xếp lại lệnh qua phép đọc/ghi đó. Nó **không** biến `count++` thành nguyên tử: `volatile int count` vẫn mất lượt cộng, vì đọc-cộng-ghi vẫn là ba bước xen kẽ được.

Dùng `volatile` cho **cờ trạng thái một-người-ghi** (`running`, `shutdownRequested`) hoặc để công bố reference tới object bất biến. Bộ đếm hay check-then-act thì dùng `AtomicXxx` hoặc lock. Double-checked locking cho singleton **bắt buộc** `volatile` ở field instance, nếu không thread khác có thể thấy object chưa khởi tạo xong.
:::

## 3. Deadlock

**Ý chính:** deadlock là khi các thread giữ lock và chờ lock của nhau theo vòng tròn, không ai nhả. Phá một trong bốn điều kiện Coffman là tránh được, thường bằng cách khoá theo thứ tự cố định.

::::deep[Demo: hai thread khoá ngược thứ tự]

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

::::

```mermaid
flowchart LR
  C[Thread checkout] -- giữ --> O((ORDERS))
  R[Thread restock] -- giữ --> I((INVENTORY))
  C -. chờ .-> I
  R -. chờ .-> O
```

Bốn điều kiện Coffman, thiếu một là không deadlock:
- **Loại trừ lẫn nhau**: lock chỉ một người giữ.
- **Giữ và chờ**: giữ lock này trong khi chờ lock khác.
- **Không cưỡng đoạt**: không ai giật lock khỏi tay thread khác.
- **Chờ vòng tròn**: A chờ B, B chờ A.

### Phát hiện

**Ý chính:** thread dump (`jstack`, `jcmd Thread.print`) tự in "Found one Java-level deadlock" kèm thread, lock và dòng code.

- `jstack <pid>` hoặc `jcmd <pid> Thread.print`: chỉ rõ thread nào giữ và chờ lock nào.
- Trong code: `ThreadMXBean.findDeadlockedThreads()` (như demo), gắn được vào health check hoặc job giám sát.
- Dấu hiệu ngoài đời: CPU gần 0 nhưng request treo, số thread `BLOCKED` tăng dần. Lấy 2–3 thread dump cách nhau vài giây để phân biệt deadlock (đứng yên) với tranh chấp lock nặng (có tiến triển).

Deadlock ở **database** (hai transaction khoá row theo thứ tự ngược nhau) thì DB tự phát hiện và huỷ một transaction; cách phòng y hệt: cập nhật row theo thứ tự cố định.

::::deep[Thread dump của demo deadlock]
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

### Phòng tránh

**Ý chính:** lấy lock theo một thứ tự toàn cục (phá "chờ vòng tròn"), hoặc `tryLock` có timeout rồi nhả hết và thử lại (phá "giữ và chờ").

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

Cả hai cách đã chạy 100.000 lần chuyển ngẫu nhiên giữa 5 tài khoản trên 8 thread: không treo, tổng tiền giữ nguyên 5.000 (đầy đủ ở Bài tập 2).

:::tradeoff[Khoá theo thứ tự cố định vs `tryLock` có timeout để tránh deadlock]{level=mid}
- **Lock ordering**: mọi chỗ cần nhiều lock đều lấy theo cùng một thứ tự (theo id, theo tên bảng...). Đơn giản, không tốn gì lúc chạy, dùng được với `synchronized`. Khó khi lock không có thứ tự tự nhiên, hoặc được lấy trong code thư viện ta không kiểm soát.
- **`tryLock(timeout)`** (`ReentrantLock`): chịu được thứ tự lấy lock bất kỳ, báo lỗi được thay vì treo vô hạn. Đổi lại code dài hơn, phải `unlock` trong `finally`, và có nguy cơ **livelock** (hai thread cùng nhả rồi cùng thử lại mãi) nên cần backoff ngẫu nhiên.

Tốt hơn cả: thiết kế để không cần giữ nhiều lock cùng lúc (gom trạng thái vào một chỗ, giữ lock thật ngắn, không gọi I/O hay callback lạ khi đang giữ lock).
:::

Bốn điều kiện Coffman áp dụng y hệt cho lock trong database. Bài [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking) chỉ cách phá từng điều kiện với InnoDB: khoá theo thứ tự id, lấy mọi lock trong một câu, bộ phát hiện deadlock. `synchronized` chỉ khoá trong một JVM, không bảo vệ dữ liệu dùng chung trong database khi chạy nhiều instance.

## Bài tập

### Bài 1: Bán hàng giới hạn số lượng

**Đề:** flash sale có 100 sản phẩm, 10.000 request mua cùng lúc trên 16 thread. Viết `buy()` trả `true` nếu mua được. Không được bán quá 100.

::::deep[Lời giải Bài 1: vòng CAS và synchronized]
Lỗi hay gặp: dùng `AtomicInteger` nhưng tách `get()` và `decrementAndGet()`. Từng bước atomic, cả cụm check-then-act thì không:

```java
boolean buy() {                       // SAI
    if (left.get() > 0) {
        sleepQuietly();               // giả lập chút xử lý giữa check và act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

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

Kết quả chạy thử (dùng `CountDownLatch` làm "phát súng" để mọi thread bắt đầu cùng lúc):

```text
naive  sold=114 left=-14
cas    sold=100 left=0
locked sold=100
```

Ghi chú senior: khi app chạy nhiều instance, tồn kho phải trừ ở **database** (`UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0` rồi kiểm tra số dòng bị ảnh hưởng) hoặc Redis `DECR`; lock trong JVM chỉ bảo vệ trong một process.
::::

### Bài 2: Chuyển tiền không deadlock

**Đề:** 5 tài khoản, mỗi tài khoản 1.000. Chạy 100.000 lệnh chuyển ngẫu nhiên trên 8 thread. Yêu cầu: không deadlock, tổng tiền luôn là 5.000. Viết hai phiên bản: lock ordering và `tryLock`.

::::deep[Lời giải Bài 2: chương trình chạy hai phiên bản]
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

    // transferOrdered và transferTryLock: như ở mục 3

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
- **Không** trộn hai phiên bản trên cùng tài khoản trong một lần chạy (xem pitfall về `synchronized` và `ReentrantLock` ở mục 1).

Muốn tự thấy deadlock, đổi `transferOrdered` thành khoá `from` rồi `to` (không sắp thứ tự): chương trình treo và `jstack` báo "Found one Java-level deadlock".
::::

## Ghi nhớ

- Giải thích được vì sao `count++` mất lượt cộng và hai dạng race: read-modify-write, check-then-act.
- Biết khi nào chọn `synchronized`, `AtomicInteger`, `LongAdder`, và khi nào phải đẩy xuống database.
- Giải thích được vì sao vòng `while (running)` treo khi thiếu `volatile`, và kể được 4–5 quan hệ happens-before.
- Kể được bốn điều kiện Coffman và hai cách phá: lock ordering, `tryLock` + backoff.
- Biết đọc thread dump để phân biệt deadlock với tranh chấp lock nặng.

## Câu hỏi phỏng vấn

### Junior

:::interview[`synchronized` hoạt động thế nào?]{level=junior}
**Mỗi object có một monitor; chỉ một thread được ở trong khối `synchronized` của cùng monitor tại một thời điểm.**

Thread khác muốn vào sẽ ở trạng thái `BLOCKED`. Method thường khoá trên `this`, `static synchronized` khoá trên object `Class`. Lock là reentrant và được nhả cả khi ra khỏi khối bằng exception. Ngoài loại trừ lẫn nhau, unlock happens-before lần lock sau trên cùng monitor, nên dữ liệu ghi trong khối được thread sau nhìn thấy.
:::

:::interview[`synchronized` trên method thường, method static và block khoá vào cái gì?]{level=junior}
**Method thường khoá `this`, method `static` khoá object `Class`, block khoá đúng object bạn truyền vào.**

- Hai thread gọi method `synchronized` trên **hai object khác nhau** không chặn nhau; trên cùng một object thì có.
- Method `static synchronized` và method thường của cùng class **không** loại trừ nhau, vì khoá hai monitor khác nhau.
- `synchronized` là reentrant: thread đang giữ khoá gọi tiếp một method `synchronized` khác của cùng object thì vào được ngay. Thread chờ monitor ở trạng thái `BLOCKED`, không phải `WAITING`.
- Block hẹp (chỉ quanh phần đọc-ghi dữ liệu chung) giữ khoá ngắn hơn; nên khoá vào một field `private final Object lock` để code bên ngoài không khoá chung với bạn.
:::

### Mid

:::interview[Race condition là gì? `count++` trên biến dùng chung sửa thế nào?]{level=mid}
**Race condition là khi kết quả phụ thuộc thứ tự xen kẽ của các thread; `count++` sửa bằng `AtomicInteger`, `LongAdder` hoặc lock, không phải `volatile`.**

`count++` là đọc-cộng-ghi, hai thread cùng đọc một giá trị sẽ mất một lượt cộng. `AtomicInteger.incrementAndGet()` dùng CAS; `LongAdder` hợp khi nhiều thread cùng ghi (metrics); `synchronized`/lock khi cần bảo vệ nhiều biến hay cả chuỗi check-then-act.
:::

:::interview[`volatile` bảo đảm gì và không bảo đảm gì?]{level=mid}
**Bảo đảm visibility và ordering, không bảo đảm atomicity.**

Ghi xong thì thread khác đọc thấy; không bị sắp xếp lại qua phép truy cập volatile; ghi volatile happens-before đọc sau đó. Thao tác nhiều bước như `count++` vẫn không nguyên tử. Dùng cho cờ dừng, công bố reference tới object bất biến, double-checked locking.
:::

:::interview[Vì sao `if (left.get() > 0) left.decrementAndGet()` vẫn bán quá số lượng dù dùng `AtomicInteger`?]{level=mid}
**Vì từng thao tác atomic nhưng cả cụm check-then-act thì không.**

Nhiều thread cùng thấy `left == 1`, cùng qua `if`, rồi cùng trừ, tồn kho thành số âm. Sửa bằng vòng CAS (`compareAndSet(current, current - 1)` chỉ thành công nếu không ai đổi giá trị giữa chừng), `updateAndGet` với điều kiện, hoặc đặt cả kiểm tra lẫn trừ trong một khối `synchronized`.
:::

:::interview[Livelock và starvation khác deadlock thế nào?]{level=mid}
**Deadlock: các thread đứng im chờ nhau mãi; livelock: vẫn chạy mà không tiến; starvation: một thread không bao giờ tới lượt.**

- Livelock: các thread vẫn chạy nhưng liên tục nhường nhau nên không ai tiến lên. Hay gặp khi mọi bên cùng `tryLock` thất bại rồi thử lại ngay sau cùng một khoảng: cùng lùi, cùng tiến, mãi mãi. Sửa bằng backoff **ngẫu nhiên** (như vòng chuyển tiền ở Bài 2).
- Starvation: một thread không bao giờ được chạy vì người khác luôn được ưu tiên. Ví dụ lock không công bằng để thread mới chen lên trước thread chờ lâu, hoặc pool bị task dài chiếm hết thread. `new ReentrantLock(true)` (fair) giảm starvation nhưng chậm hơn rõ rệt.
- Thread dump chỉ bắt được deadlock (`Found one Java-level deadlock`). Livelock và starvation phải nhận ra qua metric: CPU cao mà throughput bằng 0, hoặc một loại request luôn timeout.
:::

:::interview[`synchronized` và `ReentrantLock` khác nhau thế nào? Khi nào dùng `ReadWriteLock` hay `StampedLock`?]{level=mid}
**Cùng ngữ nghĩa khoá (loại trừ lẫn nhau, reentrant, happens-before); `ReentrantLock` thêm những thứ `synchronized` không có, đổi lại bạn phải tự `unlock()` trong `finally`.**

- `tryLock()` / `tryLock(timeout)`: không lấy được khoá thì làm việc khác thay vì đứng chờ mãi, một cách tránh deadlock. `lockInterruptibly()`: thread đang chờ khoá vẫn bị interrupt được; thread chờ `synchronized` thì không.
- `new ReentrantLock(true)`: fair, ai chờ trước vào trước; chậm hơn rõ nên chỉ bật khi starvation là vấn đề thật.
- Nhiều `Condition` trên một lock (`notFull`, `notEmpty`) thay cho một `wait`/`notify` chung của monitor.

Mặc định dùng `synchronized` (gọn, JVM tự nhả khoá). `ReentrantReadWriteLock` khi đọc nhiều ghi ít và phần đọc đủ dài; `StampedLock` thêm optimistic read cho đường đọc rất nóng, nhưng không reentrant và không có `Condition`. Trước JDK 24, `synchronized` quanh I/O làm virtual thread bị pinning nên hay được khuyên đổi sang `ReentrantLock`; JDK 24 (JEP 491) đã bỏ hạn chế đó.
:::

:::interview[CAS là gì? Các class `Atomic*` hoạt động thế nào, và khác `volatile` ở đâu?]{level=mid}
**CAS (compare-and-swap) là một lệnh CPU nguyên tử: "nếu giá trị hiện tại vẫn là `expected` thì ghi `new`, không thì báo thất bại".**

Các class `Atomic*` giữ giá trị trong một field `volatile` và cập nhật bằng CAS, ai chen vào thì thử lại.

```java
int prev, next;
do {
    prev = value.get();
    next = prev + 1;
} while (!value.compareAndSet(prev, next));   // có thread khác đổi giữa chừng thì lặp lại
```

`volatile` chỉ cho visibility nên `count++` vẫn mất lượt; `AtomicInteger` cho cả visibility lẫn đọc-sửa-ghi nguyên tử trên **một** biến mà không cần khoá (lock-free). Tranh chấp cao thì vòng CAS lặp nhiều, tốn CPU; khi đó `LongAdder` (chia ra nhiều ô đếm, cộng lại khi đọc) nhanh hơn. Bất biến trên nhiều biến cùng lúc thì quay về lock.
:::

### Senior

:::interview[Deadlock là gì, phát hiện và phòng tránh thế nào?]{level=senior}
**Các thread giữ lock và chờ lock của nhau theo vòng tròn; phát hiện bằng thread dump, phòng bằng khoá theo thứ tự toàn cục hoặc `tryLock` có timeout.**

- Cần đủ bốn điều kiện Coffman: loại trừ lẫn nhau, giữ và chờ, không cưỡng đoạt, chờ vòng tròn.
- Phát hiện: `jstack`/`jcmd Thread.print` (tự in "Found one Java-level deadlock"), `ThreadMXBean.findDeadlockedThreads()`, dấu hiệu CPU thấp mà request treo.
- Phòng tránh: khoá theo thứ tự toàn cục, `tryLock` có timeout + backoff, giữ lock ngắn, không gọi I/O/callback lạ khi đang giữ lock, hạn chế cần nhiều lock cùng lúc.
:::

:::interview[Happens-before là gì? Kể vài quan hệ happens-before quan trọng.]{level=senior}
**Quy tắc của Java Memory Model: nếu A happens-before B thì mọi thứ A ghi đều thấy được ở B và không bị sắp xếp lại qua nhau.**

Không có quan hệ này thì thread khác có thể thấy giá trị cũ, thậm chí object khởi tạo dở. Các quan hệ chính:

- Lệnh và khoá: thứ tự lệnh trong một thread; unlock monitor → lock sau trên cùng monitor; ghi volatile → đọc sau đó.
- Thread và executor: `Thread.start()` → code trong thread; code trong thread → `join()` trả về; nộp task vào executor → task chạy; task xong → `Future.get()` trả về; và tính bắc cầu.
:::

:::interview[App chạy 3 instance, `synchronized` có chặn được việc bán quá tồn kho không?]{level=senior}
**Không: lock của JVM chỉ có hiệu lực trong một process, ba pod là ba monitor khác nhau.**

Bất biến dùng chung giữa các instance phải giữ ở nơi dùng chung. Các cách: `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0` rồi kiểm tra số dòng bị ảnh hưởng, row lock (`SELECT ... FOR UPDATE`), optimistic locking bằng cột version, hoặc `DECR` nguyên tử trên Redis. Lock trong JVM vẫn giúp giảm tranh chấp trong một instance, nhưng không phải chốt chặn cuối.
:::

:::interview[Field `final` có được thread khác thấy đúng không? "Safe publication" là gì?]{level=senior}
**Có, kể cả khi reference được chia sẻ không qua đồng bộ: JMM bảo đảm field `final` gán trong constructor được mọi thread thấy đúng sau khi constructor xong.**

- Field **không** `final` thì không có bảo đảm đó. Thread khác đọc reference qua một biến thường có thể thấy object với field còn giá trị mặc định (0, `null`), vì lệnh ghi field và lệnh ghi reference được phép đảo thứ tự.
- **Safe publication** = đưa object cho thread khác qua một cạnh happens-before. Cách làm: gán vào field `volatile` hoặc `final`, gán trong `synchronized`, đặt vào collection đồng bộ (`ConcurrentHashMap`, `BlockingQueue`), khởi tạo trong static initializer, hoặc nộp vào executor.
- Object **bất biến thật** (mọi field `final`, không lộ `this` trong constructor, field kiểu mutable được copy) an toàn dù publish kiểu nào. `record` của Java có field `final` nên hưởng bảo đảm này.
- Điều kiện: `this` không lọt ra ngoài trong lúc dựng. Bẫy lộ `this`: constructor đăng ký listener (`bus.register(this)`) hoặc khởi động thread dùng `this`. Thread khác có thể thấy object dựng dở, kể cả field `final`.
:::

:::interview[ABA problem là gì khi dùng CAS, khi nào phải lo?]{level=senior}
**CAS chỉ so giá trị hiện tại với giá trị mong đợi; nếu giá trị đổi A → B → A trong lúc bạn đang tính, CAS vẫn thành công dù trạng thái đã thay đổi.**

- Với bộ đếm (`AtomicInteger`) thì ABA vô hại: 10 vẫn là 10.
- Nguy hiểm với cấu trúc lock-free dựa trên reference, ví dụ stack. Thread 1 đọc đỉnh là node A (kế tiếp là B), bị dừng; thread 2 pop A, pop B, push lại A. Thread 1 CAS đỉnh từ A sang B thành công, nhưng B đã bị lấy ra. Stack hỏng.
- Trong Java, GC làm ABA hiếm hơn C/C++ (node A không bị tái dùng địa chỉ khi còn người giữ reference), nhưng vẫn xảy ra nếu code chủ động dùng lại object (pool node).
- Sửa: `AtomicStampedReference` (kèm số phiên bản, CAS so cả reference lẫn stamp) hoặc `AtomicMarkableReference`; hoặc dùng object mới bất biến cho mỗi lần đổi. Trong code nghiệp vụ, `ConcurrentLinkedQueue` hay lock thường là lựa chọn đúng hơn tự viết cấu trúc lock-free.
:::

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
