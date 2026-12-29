import type { Notebook } from "../types";

// Sổ tay Java concurrency: thread, synchronized và volatile, executor, CompletableFuture, virtual thread. Theo Java 25 LTS.
// Luật độ dài ở types.ts.
export const javaConcurrency: Notebook = {
  id: "java-concurrency",
  title: { vi: "Java concurrency", en: "Java concurrency" },
  summary: {
    vi: "Thread, synchronized và volatile, executor, CompletableFuture, virtual thread.",
    en: "Threads, synchronized and volatile, executors, CompletableFuture, virtual threads.",
  },
  priceVnd: 19_000,
  pages: [
    {
      id: "threads",
      title: { vi: "Thread trong Java", en: "Threads in Java" },
      topics: ["concurrency"],
      picture: "threads",
      blocks: [
        {
          id: "process-thread",
          title: { vi: "Khác nhau giữa process và thread", en: "Process vs thread" },
          key: {
            vi: "Các thread trong một process dùng chung heap, còn mỗi thread có stack riêng.",
            en: "Threads in one process share the heap, while each thread has its own stack.",
          },
          hook: {
            vi: "Biến cục bộ nằm trên stack riêng, nhưng object nó trỏ tới có thể dùng chung.",
            en: "A local variable lives on its own stack, but the object it points to may be shared.",
          },
          points: [
            { vi: "Mỗi process có bộ nhớ và tài nguyên riêng.", en: "Each process has its own memory and resources." },
            { vi: "Mỗi thread còn có program counter riêng.", en: "Each thread also has its own program counter." },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Heap (chung)", en: "Heap (shared)" }, items: ["User#1", { vi: "biến static", en: "static fields" }] },
              { label: { vi: "Stack của thread A", en: "Thread A's stack" }, items: ["id = 7", "user → User#1"] },
              { label: { vi: "Stack của thread B", en: "Thread B's stack" }, items: ["id = 9", "user → User#1"] },
            ],
          },
        },
        {
          id: "start-run",
          title: { vi: "Khác nhau giữa start() và run()", en: "start() vs run()" },
          key: {
            vi: "start() tạo một thread mới để chạy; gọi run() thì chạy trên thread hiện tại.",
            en: "start() runs the task on a new thread; calling run() runs it on the current thread.",
          },
          points: [
            {
              vi: "Gọi start() lần thứ hai sẽ ném IllegalThreadStateException.",
              en: "Calling start() a second time throws IllegalThreadStateException.",
            },
            {
              vi: "Code thật thường gửi việc vào executor, ít khi tự `new Thread`.",
              en: "Real code usually submits tasks to an executor and rarely calls `new Thread`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`t.start()`",
                items: [
                  { vi: "Tạo thread mới", en: "Creates a new thread" },
                  { vi: "Chạy trên `Thread-0`", en: "Runs on `Thread-0`" },
                  { vi: "`main` chạy tiếp ngay", en: "`main` carries on at once" },
                ],
              },
              {
                name: "`t.run()`",
                items: [
                  { vi: "Không tạo thread nào", en: "Creates no thread" },
                  { vi: "Chạy trên `main`", en: "Runs on `main`" },
                  { vi: "`main` phải đợi", en: "`main` has to wait" },
                ],
              },
            ],
          },
        },
        {
          id: "states",
          title: { vi: "Vòng đời và sáu trạng thái của thread", en: "Thread lifecycle and its six states" },
          key: {
            vi: "Thread có sáu trạng thái: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING và TERMINATED.",
            en: "A thread has six states: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING and TERMINATED.",
          },
          hook: {
            vi: "Thread chờ vào `synchronized` là BLOCKED, còn chờ `ReentrantLock.lock()` là WAITING.",
            en: "A thread waiting to enter `synchronized` is BLOCKED; one waiting in `ReentrantLock.lock()` is WAITING.",
          },
          points: [
            { vi: "Chờ xong, thread quay lại RUNNABLE rồi mới chạy tiếp.", en: "After waiting, a thread returns to RUNNABLE before it continues." },
            { vi: "Platform thread đang chờ I/O vẫn hiện là RUNNABLE.", en: "A platform thread blocked on I/O still shows as RUNNABLE." },
          ],
          art: {
            kind: "tree",
            root: {
              label: "NEW",
              note: { vi: "chưa gọi `start()`", en: "`start()` not called yet" },
              children: [
                {
                  label: "RUNNABLE",
                  note: { vi: "đang chạy hoặc chờ CPU", en: "running or waiting for CPU" },
                  children: [
                    { label: "BLOCKED", note: { vi: "chờ vào `synchronized`", en: "waiting to enter `synchronized`" } },
                    { label: "WAITING", note: "`wait()`, `join()`, `park()`" },
                    { label: "TIMED_WAITING", note: "`sleep(ms)`, `wait(ms)`, `join(ms)`" },
                    { label: "TERMINATED", note: { vi: "`run()` đã kết thúc", en: "`run()` has ended" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "race",
          title: { vi: "Race condition khi nhiều thread chạy count++", en: "Race condition when threads run count++" },
          key: {
            vi: "`count++` gồm đọc, cộng, ghi; hai thread chạy xen nhau có thể mất một lần cộng.",
            en: "`count++` is a read, an add and a write, so two interleaved threads can lose an increment.",
          },
          points: [
            {
              vi: "Cách sửa: dùng `synchronized`, AtomicInteger, hoặc không chia sẻ biến đó.",
              en: "To fix it, use `synchronized` or AtomicInteger, or stop sharing the variable.",
            },
            {
              vi: "Test thường không bắt được vì lỗi phụ thuộc lịch chạy thread.",
              en: "Tests often miss it because the bug depends on thread scheduling.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "đọc count = 5", en: "reads count = 5" } },
              { lane: 1, text: { vi: "đọc count = 5", en: "reads count = 5" } },
              { lane: 0, text: { vi: "ghi count = 6", en: "writes count = 6" } },
              { lane: 1, text: { vi: "ghi count = 6, mất một lần cộng", en: "writes count = 6, one increment lost" }, bad: true },
            ],
          },
          wide: true,
        },
        {
          id: "interrupt",
          title: { vi: "Dừng thread bằng interrupt()", en: "Stopping a thread with interrupt()" },
          key: {
            vi: "interrupt() chỉ bật cờ yêu cầu dừng; code trong thread phải tự kiểm tra và thoát.",
            en: "interrupt() only sets a flag asking the thread to stop; its code must check and exit.",
          },
          points: [
            {
              vi: "Bắt exception thì bật lại cờ hoặc ném tiếp, đừng bỏ qua.",
              en: "When you catch the exception, restore the flag or rethrow; never ignore it.",
            },
            {
              vi: "Vòng lặp tính toán phải tự kiểm tra `isInterrupted()`.",
              en: "A compute loop has to check `isInterrupted()` itself.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "`main` gọi `worker.interrupt()`", en: "`main` calls `worker.interrupt()`" },
              { vi: "`sleep()` ném InterruptedException, cờ bị xoá", en: "`sleep()` throws InterruptedException, the flag is cleared" },
              { vi: "bật lại cờ: `Thread.currentThread().interrupt()`", en: "restore it: `Thread.currentThread().interrupt()`" },
              { vi: "worker thoát khỏi `run()`", en: "worker returns from `run()`" },
            ],
          },
        },
        {
          id: "daemon",
          title: { vi: "Daemon thread và lúc JVM thoát", en: "Daemon threads and JVM exit" },
          key: {
            vi: "JVM thoát khi chỉ còn daemon thread; một thread thường còn chạy thì JVM chưa thoát.",
            en: "The JVM exits once only daemon threads remain; one running non-daemon thread keeps it up.",
          },
          points: [
            {
              vi: "Phải gọi setDaemon(true) trước start(), nếu không sẽ ném exception.",
              en: "Call setDaemon(true) before start(), or it throws an exception.",
            },
            {
              vi: "Virtual thread luôn là daemon, setDaemon(false) sẽ ném exception.",
              en: "Virtual threads are always daemon; setDaemon(false) throws an exception.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Thread thường", en: "Non-daemon" },
                items: [
                  { vi: "JVM chờ nó chạy xong", en: "The JVM waits for it to finish" },
                  { vi: "`finally` chạy bình thường", en: "`finally` runs as usual" },
                  { vi: "Ví dụ: `main`", en: "Example: `main`" },
                ],
              },
              {
                name: "Daemon",
                items: [
                  { vi: "JVM thoát là dừng ngay", en: "Stops abruptly at JVM exit" },
                  { vi: "`finally` có thể không chạy", en: "`finally` may not run" },
                  { vi: "Ví dụ: thread của commonPool", en: "Example: commonPool threads" },
                ],
              },
            ],
          },
        },
        {
          id: "deadlock",
          title: { vi: "Deadlock giữa hai thread", en: "Deadlock between two threads" },
          key: {
            vi: "Deadlock là hai thread giữ khoá của mình và chờ khoá của nhau mãi mãi.",
            en: "A deadlock is two threads each holding a lock and waiting forever for the other's.",
          },
          hook: {
            vi: "Database tự phát hiện deadlock và rollback một transaction; JVM để các thread treo.",
            en: "A database detects a deadlock and rolls back one transaction; the JVM leaves the threads stuck.",
          },
          points: [
            {
              vi: "Phòng tránh bằng cách luôn lấy khoá theo cùng một thứ tự.",
              en: "Prevent it by always taking the locks in the same order.",
            },
            {
              vi: "tryLock có timeout cho phép bỏ cuộc rồi thử lại.",
              en: "tryLock with a timeout lets a thread give up and retry.",
            },
            {
              vi: "Thread dump từ `jstack` chỉ ra các thread đang deadlock.",
              en: "A thread dump from `jstack` names the deadlocked threads.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "giữ khoá 1", en: "holds lock 1" } },
              { lane: 1, text: { vi: "giữ khoá 2", en: "holds lock 2" } },
              { lane: 0, text: { vi: "chờ khoá 2", en: "waits for lock 2" }, to: true, bad: true },
              { lane: 1, text: { vi: "chờ khoá 1", en: "waits for lock 1" }, to: true, bad: true },
            ],
          },
        },
        {
          id: "threadlocal",
          title: { vi: "ThreadLocal trong thread pool", en: "ThreadLocal in a thread pool" },
          key: {
            vi: "ThreadLocal cho mỗi thread một giá trị riêng của cùng một biến.",
            en: "ThreadLocal gives each thread its own value of the same variable.",
          },
          hook: {
            vi: "Thread trong pool được dùng lại, nên request sau có thể thấy dữ liệu của request trước.",
            en: "Pool threads are reused, so a later request can see an earlier request's data.",
          },
          points: [
            {
              vi: "Luôn gọi remove() trong `finally`; quên thì còn rò bộ nhớ.",
              en: "Always call remove() in `finally`; forgetting it also leaks memory.",
            },
            {
              vi: "Transaction của Spring, SecurityContext và MDC đều dựa trên ThreadLocal.",
              en: "Spring transactions, SecurityContext and MDC all rely on ThreadLocal.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "request 1 trên worker-1 gọi `set(lan)`", en: "request 1 on worker-1 calls `set(lan)`" },
              { vi: "request 1 xong nhưng quên `remove()`", en: "request 1 ends but forgets `remove()`" },
              { vi: "worker-1 về pool, vẫn giữ giá trị cũ", en: "worker-1 goes back to the pool with the old value" },
              { vi: "request 2 trên worker-1 đọc được dữ liệu của Lan", en: "request 2 on worker-1 reads Lan's data" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Thread Java có những trạng thái nào?",
            en: "What states can a Java thread be in?",
          },
          a: {
            vi: "Có sáu trạng thái: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING và TERMINATED. BLOCKED là chờ vào synchronized, còn WAITING là chờ thread khác đánh thức hoặc kết thúc.",
            en: "There are six: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING and TERMINATED. BLOCKED means waiting to enter synchronized; WAITING means waiting for another thread to wake it or finish.",
          },
          question: { topic: "concurrency", slug: "java-thread-lifecycle-states" },
        },
        {
          q: {
            vi: "Bắt InterruptedException rồi làm gì?",
            en: "What do you do after catching InterruptedException?",
          },
          a: {
            vi: "Em ném tiếp nếu method cho phép; nếu không thì gọi Thread.currentThread().interrupt() để bật lại cờ rồi thoát. Bỏ qua exception thì code bên ngoài không biết thread đã được yêu cầu dừng.",
            en: "I rethrow it if the method allows; otherwise I call Thread.currentThread().interrupt() to restore the flag and then exit. If I ignore it, the calling code never learns the thread was asked to stop.",
          },
          question: { topic: "concurrency", slug: "interruptedexception-handling" },
        },
        {
          q: { vi: "Race condition là gì?", en: "What is a race condition?" },
          a: {
            vi: "Là lỗi khi kết quả phụ thuộc vào thứ tự chạy của các thread. Ví dụ hai thread cùng chạy `count++`, cả hai đọc 5 rồi cùng ghi 6, nên mất một lần cộng.",
            en: "It is a bug where the result depends on the order threads run in. For example, two threads run `count++`, both read 5 and both write 6, so one increment is lost.",
          },
          question: { topic: "concurrency", slug: "java-race-condition" },
        },
      ],
      recall: [
        { vi: "Các thread chung heap, mỗi thread có stack riêng.", en: "Threads share the heap; each has its own stack." },
        { vi: "start() tạo thread mới, run() chạy trên thread hiện tại.", en: "start() uses a new thread; run() uses the current one." },
        { vi: "BLOCKED là đang chờ vào khối synchronized.", en: "BLOCKED means waiting to enter a synchronized block." },
        { vi: "count++ gồm ba bước nên không nguyên tử.", en: "count++ takes three steps, so it isn't atomic." },
        { vi: "Bắt InterruptedException thì bật lại cờ hoặc ném tiếp.", en: "After catching InterruptedException, restore the flag or rethrow." },
        { vi: "Dùng ThreadLocal trong pool phải remove() trong finally.", en: "With ThreadLocal in a pool, call remove() in finally." },
      ],
    },
    {
      id: "synchronized-volatile",
      title: {
        vi: "synchronized và volatile",
        en: "synchronized and volatile",
      },
      topics: ["concurrency"],
      blocks: [
        {
          id: "three-problems",
          title: { vi: "Tính nguyên tử, tính nhìn thấy và thứ tự lệnh", en: "Atomicity, visibility and ordering" },
          key: {
            vi: "Code đa luồng đúng cần ba điều: tính nguyên tử, tính nhìn thấy và thứ tự.",
            en: "Correct concurrent code needs three things: atomicity, visibility and ordering.",
          },
          hook: {
            vi: "volatile đảm bảo tính nhìn thấy và thứ tự; synchronized đảm bảo cả ba.",
            en: "volatile guarantees visibility and ordering; synchronized guarantees all three.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Vấn đề", en: "Problem" }, { vi: "Lỗi", en: "Bug" }, "synchronized", "volatile"],
            rows: [
              [{ vi: "Nguyên tử", en: "Atomicity" }, { vi: "count++ mất lần cộng", en: "count++ loses increments" }, "✓", "✗"],
              [{ vi: "Nhìn thấy", en: "Visibility" }, { vi: "thread khác đọc giá trị cũ", en: "another thread reads a stale value" }, "✓", "✓"],
              [{ vi: "Thứ tự", en: "Ordering" }, { vi: "JIT, CPU đảo lệnh", en: "JIT or CPU reorders" }, "✓", "✓"],
            ],
          },
        },
        {
          id: "synchronized",
          title: { vi: "Khoá monitor với synchronized", en: "Locking a monitor with synchronized" },
          key: {
            vi: "synchronized lấy monitor của một object, nên mỗi lúc chỉ một thread chạy đoạn đó.",
            en: "synchronized takes an object's monitor, so only one thread runs that code at a time.",
          },
          points: [
            {
              vi: "Method thường khoá trên `this`, method static khoá trên `Foo.class`.",
              en: "An instance method locks on `this`, a static method on `Foo.class`.",
            },
            {
              vi: "Hai method synchronized của cùng object chặn nhau vì chung `this`.",
              en: "Two synchronized methods of one object block each other: both lock `this`.",
            },
            {
              vi: "Khoá trên object `private final`; String có thể bị nơi khác khoá.",
              en: "Lock on a `private final` object; other code may lock the same String.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "lấy khoá, vào khối", en: "takes the lock, enters" } },
              { lane: 1, text: { vi: "tới sau: BLOCKED", en: "arrives later: BLOCKED" }, bad: true },
              { lane: 0, text: { vi: "ra khỏi khối, nhả khoá", en: "leaves the block, releases the lock" }, to: true },
              { lane: 1, text: { vi: "tới lượt lấy khoá", en: "now takes the lock" } },
            ],
          },
        },
        {
          id: "reentrant",
          title: { vi: "Khoá tái nhập (reentrant)", en: "Reentrant locking" },
          key: {
            vi: "Thread đang giữ khoá được vào lại chính khoá đó, JVM đếm số lần vào.",
            en: "A thread that holds a lock can enter it again, and the JVM counts the entries.",
          },
          hook: {
            vi: "Trong hình, `a()` và `b()` là hai method synchronized của cùng một object.",
            en: "In the drawing, `a()` and `b()` are two synchronized methods of one object.",
          },
          points: [
            {
              vi: "Nhờ vậy a() gọi b() không tự deadlock.",
              en: "So a() can call b() without deadlocking itself.",
            },
            {
              vi: "ReentrantLock cũng vậy: unlock() phải đủ số lần lock().",
              en: "ReentrantLock works the same way: each lock() needs its own unlock().",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "vào `a()`: số lần = 1", en: "enter `a()`: count = 1" },
              { vi: "`a()` gọi `b()`: số lần = 2", en: "`a()` calls `b()`: count = 2" },
              { vi: "ra khỏi `b()`: số lần = 1, vẫn giữ khoá", en: "leave `b()`: count = 1, still holding the lock" },
              { vi: "ra khỏi `a()`: số lần = 0, nhả khoá", en: "leave `a()`: count = 0, lock released" },
            ],
          },
        },
        {
          id: "happens-before",
          title: { vi: "Quan hệ happens-before", en: "The happens-before relation" },
          key: {
            vi: "A happens-before B nghĩa là B chắc chắn thấy mọi thứ A đã ghi.",
            en: "A happens-before B means B is guaranteed to see everything A wrote.",
          },
          hook: {
            vi: "Quan hệ này bắc cầu: biến thường ghi trước biến volatile cũng được thấy.",
            en: "The relation is transitive: a plain write made before a volatile write is visible too.",
          },
          points: [
            {
              vi: "Nhả khoá happens-before lần khoá sau trên cùng object.",
              en: "An unlock happens-before a later lock on the same object.",
            },
            {
              vi: "t.start() happens-before code trong t; code đó happens-before t.join() trả về.",
              en: "t.start() happens-before the code in t, which happens-before t.join() returning.",
            },
            {
              vi: "Thiếu quan hệ này, thread khác có thể đọc giá trị cũ.",
              en: "Without it, another thread may read a stale value.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "`data = 42` (biến thường)", en: "`data = 42` (plain field)" } },
              { lane: 0, text: "`ready = true` (volatile)", to: true },
              { lane: 1, text: { vi: "đọc `ready` thấy true", en: "reads `ready` and sees true" } },
              { lane: 1, text: { vi: "đọc `data` chắc chắn ra 42", en: "reads `data`, guaranteed to be 42" } },
            ],
          },
          wide: true,
        },
        {
          id: "volatile",
          title: { vi: "Biến volatile làm cờ dừng thread", en: "A volatile field as a stop flag" },
          key: {
            vi: "volatile đảm bảo tính nhìn thấy và thứ tự, nhưng không làm count++ nguyên tử.",
            en: "volatile guarantees visibility and ordering, but it doesn't make count++ atomic.",
          },
          hook: {
            vi: "Khai báo cờ là `volatile boolean running = true;`, vòng lặp kiểm tra `while (running)`.",
            en: "Declare the flag as `volatile boolean running = true;` and loop with `while (running)`.",
          },
          points: [
            {
              vi: "Dùng khi giá trị mới không phụ thuộc giá trị cũ.",
              en: "Use it when the new value doesn't depend on the old one.",
            },
            {
              vi: "Mảng volatile chỉ áp dụng cho tham chiếu, phần tử thì không.",
              en: "On an array, volatile covers the reference, not the elements.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "volatile là đủ", en: "volatile is enough" },
                items: [
                  { vi: "Cờ dừng `running`", en: "A `running` flag" },
                  { vi: "Chỉ ghi `false`", en: "Only writes `false`" },
                  { vi: "Thread kia sẽ dừng", en: "The other thread stops" },
                ],
              },
              {
                name: { vi: "volatile chưa đủ", en: "volatile is not enough" },
                items: [
                  { vi: "Biến đếm `count++`", en: "A `count++` counter" },
                  { vi: "Đọc rồi mới ghi", en: "Reads, then writes" },
                  { vi: "Vẫn mất lần cộng", en: "Still loses increments" },
                ],
              },
            ],
          },
        },
        {
          id: "atomic",
          title: { vi: "AtomicInteger và phép CAS", en: "AtomicInteger and CAS" },
          key: {
            vi: "AtomicInteger dùng CAS (compare-and-swap): giá trị chưa đổi thì ghi, đã đổi thì thử lại.",
            en: "AtomicInteger uses CAS (compare-and-swap): it writes if the value is unchanged, otherwise it retries.",
          },
          points: [
            {
              vi: "Rất nhiều thread cùng đếm thì LongAdder nhanh hơn AtomicLong.",
              en: "When many threads count at once, LongAdder is faster than AtomicLong.",
            },
            {
              vi: "Đếm theo key: `map.merge(key, 1, Integer::sum)` của ConcurrentHashMap.",
              en: "To count per key, use ConcurrentHashMap: `map.merge(key, 1, Integer::sum)`.",
            },
            {
              vi: "Lỗi ABA: giá trị đổi rồi về cũ, dùng AtomicStampedReference.",
              en: "ABA problem: a value changes and changes back; use AtomicStampedReference.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "đọc 5", en: "reads 5" } },
              { lane: 1, text: { vi: "đọc 5", en: "reads 5" } },
              { lane: 0, text: { vi: "CAS 5 → 6: ghi được", en: "CAS 5 → 6: succeeds" } },
              { lane: 1, text: { vi: "CAS 5 → 6: thất bại", en: "CAS 5 → 6: fails" }, bad: true },
              { lane: 1, text: { vi: "đọc lại 6, CAS 6 → 7", en: "rereads 6, CAS 6 → 7" } },
            ],
          },
        },
        {
          id: "reentrantlock",
          title: { vi: "Khác nhau giữa synchronized và ReentrantLock", en: "synchronized vs ReentrantLock" },
          key: {
            vi: "Mặc định dùng synchronized; cần tryLock, timeout hoặc khoá công bằng thì dùng ReentrantLock.",
            en: "Use synchronized by default, and ReentrantLock when you need tryLock, a timeout or fairness.",
          },
          hook: {
            vi: "Thread đang chờ vào synchronized không interrupt được; chờ bằng `lockInterruptibly()` thì được.",
            en: "A thread waiting to enter synchronized can't be interrupted; one in `lockInterruptibly()` can.",
          },
          points: [
            {
              vi: "Cả hai đều tái nhập được và đảm bảo happens-before.",
              en: "Both are reentrant and both guarantee happens-before.",
            },
            {
              vi: "Gọi `lock()` ngay trước `try`, gọi `unlock()` trong `finally`.",
              en: "Call `lock()` right before `try`, and `unlock()` in `finally`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "synchronized",
                items: [
                  { vi: "JVM tự nhả khoá", en: "The JVM releases the lock" },
                  { vi: "Chờ tới khi có khoá", en: "Waits until it gets the lock" },
                  { vi: "Không có chế độ công bằng", en: "Has no fair mode" },
                  { vi: "Một hàng chờ", en: "One wait set" },
                ],
              },
              {
                name: "ReentrantLock",
                items: [
                  { vi: "Phải tự gọi `unlock()`", en: "You must call `unlock()`" },
                  { vi: "`tryLock()` có timeout", en: "`tryLock()` takes a timeout" },
                  { vi: "Công bằng: `new ReentrantLock(true)`", en: "Fair: `new ReentrantLock(true)`" },
                  { vi: "Nhiều Condition", en: "Several Conditions" },
                ],
              },
            ],
          },
        },
        {
          id: "dcl",
          title: { vi: "Double-checked locking cần volatile", en: "Double-checked locking needs volatile" },
          key: {
            vi: "Thiếu volatile trong double-checked locking, thread khác có thể thấy object chưa khởi tạo xong.",
            en: "Without volatile in double-checked locking, another thread may see a partly constructed object.",
          },
          points: [
            {
              vi: "Khai báo đúng: `private static volatile Foo instance;`",
              en: "Correct declaration: `private static volatile Foo instance;`",
            },
            {
              vi: "Kiểm tra lần hai vì thread khác có thể vừa tạo xong.",
              en: "The second check is there because another thread may have just created it.",
            },
            {
              vi: "Holder class hoặc enum gọn hơn: JVM chỉ khởi tạo một lần.",
              en: "A holder class or an enum is simpler: the JVM initializes it once.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread A", "Thread B"],
            steps: [
              { lane: 0, text: { vi: "thấy null, lấy khoá", en: "sees null, takes the lock" } },
              { lane: 0, text: { vi: "gán `instance` trước khi ghi xong field", en: "sets `instance` before its fields" }, to: true },
              { lane: 1, text: { vi: "thấy `instance` khác null", en: "sees `instance` is not null" } },
              { lane: 1, text: { vi: "đọc field ra giá trị mặc định", en: "reads default field values" }, bad: true },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "volatile khác synchronized thế nào?",
            en: "How does volatile differ from synchronized?",
          },
          a: {
            vi: "volatile đảm bảo thread khác thấy giá trị mới nhất, nhưng không khoá nên count++ vẫn sai. synchronized cho mỗi lúc một thread vào, nên cả đoạn code bên trong là nguyên tử.",
            en: "volatile makes other threads see the latest value, but it doesn't lock, so count++ is still wrong. synchronized lets one thread in at a time, so the whole block is atomic.",
          },
          question: { topic: "concurrency", slug: "volatile-happens-before" },
        },
        {
          q: {
            vi: "synchronized hoạt động thế nào?",
            en: "How does synchronized work?",
          },
          a: {
            vi: "Thread phải lấy được monitor của object thì mới vào, thread khác tới sau sẽ BLOCKED. Khi nhả khoá, mọi thay đổi của nó được thread lấy khoá tiếp theo nhìn thấy.",
            en: "A thread must take the object's monitor to enter; later threads become BLOCKED. When it releases the lock, the next thread to take it sees all of its changes.",
          },
          question: { topic: "concurrency", slug: "synchronized-how-it-works" },
        },
        {
          q: {
            vi: "Khi nào dùng ReentrantLock thay synchronized?",
            en: "When use ReentrantLock over synchronized?",
          },
          a: {
            vi: "Em dùng ReentrantLock khi cần tryLock có timeout, khoá công bằng hoặc nhiều Condition. Còn lại em dùng synchronized vì ngắn hơn và JVM tự nhả khoá khi có exception.",
            en: "I use ReentrantLock when I need tryLock with a timeout, fairness or several Conditions. Otherwise I use synchronized: it is shorter, and the JVM releases the lock on an exception.",
          },
          question: { topic: "concurrency", slug: "synchronized-vs-reentrantlock" },
        },
      ],
      recall: [
        { vi: "Cần đủ nguyên tử, nhìn thấy và thứ tự.", en: "You need atomicity, visibility and ordering." },
        { vi: "Method thường có synchronized thì khoá trên this.", en: "A synchronized instance method locks on this." },
        { vi: "Thread đang giữ khoá được vào lại khoá đó.", en: "A thread holding a lock can enter it again." },
        { vi: "volatile không làm count++ nguyên tử.", en: "volatile doesn't make count++ atomic." },
        { vi: "Nhiều thread cùng đếm: dùng AtomicInteger hoặc LongAdder.", en: "For shared counters, use AtomicInteger or LongAdder." },
        { vi: "Với ReentrantLock, luôn gọi unlock() trong finally.", en: "With ReentrantLock, always call unlock() in finally." },
      ],
    },
    {
      id: "executors",
      title: {
        vi: "Executor và thread pool",
        en: "Executors and thread pools",
      },
      topics: ["concurrency"],
      blocks: [
        {
          id: "why-pool",
          title: { vi: "Lý do dùng thread pool", en: "Why use a thread pool" },
          key: {
            vi: "Thread pool dùng lại thread có sẵn và giới hạn số thread chạy cùng lúc.",
            en: "A thread pool reuses existing threads and limits how many run at once.",
          },
          points: [
            {
              vi: "Mỗi platform thread chiếm một thread hệ điều hành và stack riêng.",
              en: "Each platform thread takes up an OS thread and its own stack.",
            },
            {
              vi: "Virtual thread tạo rất rẻ nên không cần pool.",
              en: "Virtual threads are cheap to create, so they don't need a pool.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              "`submit(task)`",
              { vi: "việc vào hàng đợi", en: "the task is queued" },
              { vi: "worker rảnh lấy việc và chạy", en: "a free worker takes it and runs it" },
              { vi: "worker quay lại lấy việc tiếp theo", en: "the worker comes back for the next task" },
            ],
          },
        },
        {
          id: "tpe-flow",
          title: {
            vi: "Thứ tự ThreadPoolExecutor xử lý việc mới",
            en: "How ThreadPoolExecutor handles a new task",
          },
          key: {
            vi: "Pool tạo thread tới core, rồi xếp hàng đợi, rồi tăng tới max, rồi từ chối.",
            en: "The pool adds threads up to core, then queues, then grows to max, then rejects.",
          },
          hook: {
            vi: "Hàng đợi không giới hạn thì không bao giờ đầy, nên pool không vượt quá core.",
            en: "An unbounded queue never fills up, so the pool never grows past core.",
          },
          points: [
            {
              vi: "Hình: core 2, hàng đợi 3, max 4, chưa việc nào xong.",
              en: "In the drawing: core 2, queue 3, max 4, and no task has finished.",
            },
            {
              vi: "Thread vượt core tự kết thúc khi rảnh quá keepAliveTime.",
              en: "Threads above core end after being idle longer than keepAliveTime.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "1. Tạo thread core", en: "1. Add core threads" }, items: [{ vi: "việc 1", en: "task 1" }, { vi: "việc 2", en: "task 2" }] },
              {
                label: { vi: "2. Vào hàng đợi", en: "2. Queue" },
                items: [
                  { vi: "việc 3", en: "task 3" },
                  { vi: "việc 4", en: "task 4" },
                  { vi: "việc 5", en: "task 5" },
                ],
              },
              { label: { vi: "3. Tăng tới max", en: "3. Grow to max" }, items: [{ vi: "việc 6", en: "task 6" }, { vi: "việc 7", en: "task 7" }] },
              { label: { vi: "4. Từ chối", en: "4. Reject" }, items: [{ vi: "việc 8", en: "task 8" }] },
            ],
          },
          wide: true,
        },
        {
          id: "factories",
          title: { vi: "Rủi ro của newFixedThreadPool và newCachedThreadPool", en: "Risks of newFixedThreadPool and newCachedThreadPool" },
          key: {
            vi: "newFixedThreadPool không giới hạn hàng đợi, còn newCachedThreadPool không giới hạn số thread.",
            en: "newFixedThreadPool has an unbounded queue, and newCachedThreadPool has an unbounded thread count.",
          },
          points: [
            {
              vi: "newSingleThreadExecutor cũng có hàng đợi không giới hạn.",
              en: "newSingleThreadExecutor has an unbounded queue too.",
            },
            {
              vi: "Production nên tự tạo ThreadPoolExecutor với hàng đợi có giới hạn.",
              en: "In production, create a ThreadPoolExecutor with a bounded queue.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Fixed",
                items: [
                  { vi: "Số thread cố định", en: "Fixed number of threads" },
                  { vi: "Hàng đợi không giới hạn", en: "The queue is unbounded" },
                  { vi: "Việc dồn lại, hết heap", en: "Tasks fill the heap" },
                ],
              },
              {
                name: "Cached",
                items: [
                  { vi: "Thiếu là tạo thêm", en: "Adds threads as needed" },
                  { vi: "Hàng đợi không giữ việc", en: "The queue holds no tasks" },
                  { vi: "Tới hàng nghìn thread", en: "Thousands of threads" },
                ],
              },
            ],
          },
        },
        {
          id: "rejection",
          title: { vi: "RejectedExecutionHandler khi pool đầy", en: "RejectedExecutionHandler when the pool is full" },
          key: {
            vi: "Khi pool đầy, RejectedExecutionHandler xử lý việc mới; mặc định ném RejectedExecutionException.",
            en: "When the pool is full, a RejectedExecutionHandler handles new tasks; the default throws RejectedExecutionException.",
          },
          points: [
            {
              vi: "Sau shutdown(), việc gửi thêm cũng bị từ chối.",
              en: "After shutdown(), newly submitted tasks are rejected too.",
            },
            {
              vi: "CallerRunsPolicy không mất việc nhưng có thể chặn thread xử lý request.",
              en: "CallerRunsPolicy loses no tasks but can block the request thread.",
            },
          ],
          art: {
            kind: "table",
            head: ["Policy", { vi: "Làm gì", en: "Does" }],
            rows: [
              ["AbortPolicy", { vi: "ném exception (mặc định)", en: "throws an exception (default)" }],
              ["CallerRunsPolicy", { vi: "thread gửi việc tự chạy việc đó", en: "the submitting thread runs it" }],
              ["DiscardPolicy", { vi: "bỏ việc mới, không báo lỗi", en: "drops the new task without an error" }],
              ["DiscardOldestPolicy", { vi: "bỏ việc cũ nhất trong hàng đợi, thử lại", en: "drops the oldest queued task, retries" }],
            ],
          },
        },
        {
          id: "sizing",
          title: { vi: "Công thức chọn số thread cho pool", en: "A formula for thread pool size" },
          key: {
            vi: "Việc tính toán dùng số thread bằng số core; việc chờ I/O cần nhiều hơn.",
            en: "CPU-bound work needs about one thread per core; I/O-bound work needs more.",
          },
          points: [
            {
              vi: "Số thread = core × (1 + chờ / tính), rồi load test.",
              en: "Threads = cores × (1 + wait / compute), then load test.",
            },
            {
              vi: "Việc nào cũng gọi DB thì thread thừa chỉ chờ connection.",
              en: "If every task uses the DB, extra threads just wait for a connection.",
            },
            {
              vi: "Hình dưới tính theo công thức cho máy 8 core.",
              en: "The bars below apply the formula to 8 cores.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Chỉ tính toán, không chờ", en: "Compute only, no waiting" }, value: 8, show: { vi: "8 thread", en: "8 threads" } },
              { label: { vi: "Chờ 10 ms, tính 10 ms", en: "Wait 10 ms, compute 10 ms" }, value: 16, show: { vi: "16 thread", en: "16 threads" } },
              { label: { vi: "Chờ 40 ms, tính 10 ms", en: "Wait 40 ms, compute 10 ms" }, value: 40, show: { vi: "40 thread", en: "40 threads" } },
              { label: { vi: "Chờ 90 ms, tính 10 ms", en: "Wait 90 ms, compute 10 ms" }, value: 80, show: { vi: "80 thread", en: "80 threads" } },
            ],
          },
        },
        {
          id: "exceptions",
          title: { vi: "Exception trong execute() và submit()", en: "Exceptions in execute() and submit()" },
          key: {
            vi: "execute() làm worker chết vì exception; submit() giữ exception trong Future tới khi gọi get().",
            en: "With execute() an exception ends the worker; submit() keeps it in the Future until get().",
          },
          points: [
            {
              vi: "Dùng submit() mà không gọi get() thì không thấy lỗi.",
              en: "If you use submit() and never call get(), you never see the error.",
            },
            {
              vi: "scheduleAtFixedRate dừng hẳn sau lần chạy đầu tiên ném exception.",
              en: "scheduleAtFixedRate stops for good after the first run that throws.",
            },
            {
              vi: "Với execute(), lỗi tới UncaughtExceptionHandler, mặc định in stack trace.",
              en: "With execute(), the error goes to the UncaughtExceptionHandler, which prints a stack trace by default.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`execute()`",
                items: [
                  { vi: "Worker chết", en: "The worker dies" },
                  { vi: "Pool tạo worker mới", en: "The pool adds a new one" },
                  { vi: "Thấy lỗi ngay", en: "The error shows at once" },
                ],
              },
              {
                name: "`submit()`",
                items: [
                  { vi: "Worker vẫn sống", en: "The worker survives" },
                  { vi: "Lỗi nằm trong Future", en: "The Future keeps the error" },
                  { vi: "Thấy lỗi khi gọi `get()`", en: "The error shows at `get()`" },
                ],
              },
            ],
          },
        },
        {
          id: "shutdown",
          title: { vi: "Tắt pool với shutdown() và shutdownNow()", en: "Stopping a pool with shutdown() and shutdownNow()" },
          key: {
            vi: "shutdown() ngừng nhận việc và chạy nốt; shutdownNow() interrupt thread, trả lại việc chưa chạy.",
            en: "shutdown() takes no new tasks and finishes the rest; shutdownNow() interrupts and returns queued tasks.",
          },
          points: [
            {
              vi: "Bước chờ trong hình: `pool.awaitTermination(30, SECONDS)`, hết giờ trả về false.",
              en: "The wait in the drawing is `pool.awaitTermination(30, SECONDS)`, which returns false on timeout.",
            },
            {
              vi: "Từ Java 19, close() gọi shutdown() và chờ mọi việc xong.",
              en: "Since Java 19, close() calls shutdown() and waits for every task.",
            },
            {
              vi: "shutdownNow() không dừng được việc bỏ qua interrupt.",
              en: "shutdownNow() can't stop a task that ignores interrupts.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Code tắt pool", en: "Shutdown code" }, "Pool"],
            steps: [
              { lane: 0, text: "`shutdown()`", to: true },
              { lane: 1, text: { vi: "không nhận việc mới, chạy nốt", en: "takes no new tasks, finishes the rest" } },
              { lane: 0, text: { vi: "chờ tối đa 30 giây", en: "waits up to 30 seconds" } },
              { lane: 1, text: { vi: "quá 30 giây vẫn còn việc", en: "still busy after 30 seconds" }, bad: true },
              { lane: 0, text: "`shutdownNow()`", to: true },
              { lane: 1, text: { vi: "interrupt worker, trả lại việc chưa chạy", en: "interrupts workers, returns queued tasks" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "ThreadPoolExecutor xử lý việc mới thế nào?",
            en: "How does ThreadPoolExecutor handle a new task?",
          },
          a: {
            vi: "Nếu số thread chưa đủ core thì pool tạo thread mới, đủ rồi thì đưa việc vào hàng đợi. Hàng đợi đầy mới tăng thread tới max; tới max mà vẫn đầy thì từ chối theo RejectedExecutionHandler.",
            en: "Below core size the pool adds a thread; at core size it queues the task. Only when the queue is full does it grow to max, and at max with a full queue it rejects through the RejectedExecutionHandler.",
          },
          question: { topic: "concurrency", slug: "executorservice-thread-pool-basics" },
        },
        {
          q: {
            vi: "Chọn kích thước thread pool thế nào?",
            en: "How do you size a thread pool?",
          },
          a: {
            vi: "Việc tính toán thì em lấy số thread bằng số core. Việc chờ I/O thì em lấy số core nhân với (1 + thời gian chờ / thời gian tính), rồi load test và so với số connection của DB để chỉnh.",
            en: "For CPU-bound work I use one thread per core. For I/O-bound work I start from cores × (1 + wait time / compute time), then load test and check it against the DB connection pool.",
          },
          question: { topic: "concurrency", slug: "thread-pool-sizing" },
        },
        {
          q: {
            vi: "Exception trong việc gửi vào pool đi đâu?",
            en: "Where does an exception in a pooled task go?",
          },
          a: {
            vi: "Với execute(), exception tới UncaughtExceptionHandler và worker đó bị thay. Với submit(), exception nằm trong Future, chỉ hiện ra khi gọi get(), nên em luôn gọi get() hoặc tự bắt và ghi log trong task.",
            en: "With execute() it reaches the UncaughtExceptionHandler and the worker is replaced. With submit() it stays in the Future until get(), so I always call get() or catch and log inside the task.",
          },
          question: { topic: "concurrency", slug: "exception-in-executor-and-async-thread" },
        },
      ],
      recall: [
        { vi: "Đủ core, đầy hàng đợi, tới max, rồi từ chối.", en: "Order: fill core, fill the queue, grow to max, reject." },
        { vi: "Hàng đợi không giới hạn thì pool không vượt core.", en: "With an unbounded queue the pool never exceeds core." },
        { vi: "Pool đầy, mặc định AbortPolicy ném exception.", en: "When the pool is full, the default AbortPolicy throws." },
        { vi: "CallerRunsPolicy bắt thread gửi việc tự chạy.", en: "CallerRunsPolicy makes the submitting thread run the task." },
        { vi: "submit() giữ exception trong Future tới khi get().", en: "submit() keeps the exception in the Future until get()." },
        { vi: "Tắt pool: gọi shutdown() rồi awaitTermination().", en: "To stop a pool, call shutdown(), then awaitTermination()." },
      ],
    },
    {
      id: "completable-future",
      title: { vi: "CompletableFuture", en: "CompletableFuture" },
      topics: ["concurrency"],
      blocks: [
        {
          id: "future-vs-cf",
          title: { vi: "Khác nhau giữa Future và CompletableFuture", en: "Future vs CompletableFuture" },
          key: {
            vi: "Future phải chặn ở get(); CompletableFuture nối bước tiếp theo và bắt lỗi không cần chặn.",
            en: "Future makes you block on get(); CompletableFuture chains steps and handles errors without blocking.",
          },
          hook: {
            vi: "CompletableFuture cũng là một Future, nên gọi `get()` trên nó vẫn chặn thread.",
            en: "A CompletableFuture is also a Future, so calling `get()` on it still blocks the thread.",
          },
          points: [
            {
              vi: "Ví dụ: `supplyAsync(() -> loadUser(id), ioPool).thenApply(User::name)`",
              en: "Example: `supplyAsync(() -> loadUser(id), ioPool).thenApply(User::name)`",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Future",
                items: [
                  { vi: "Muốn có kết quả phải gọi `get()`", en: "You call `get()` for the result" },
                  { vi: "Lỗi chỉ hiện ra ở `get()`", en: "Errors surface only at `get()`" },
                  { vi: "Không tự đặt được kết quả", en: "You can't set the result yourself" },
                ],
              },
              {
                name: "CompletableFuture",
                items: [
                  { vi: "`thenApply()` nối bước tiếp theo", en: "`thenApply()` adds the next step" },
                  { vi: "`exceptionally()` xử lý lỗi", en: "`exceptionally()` handles the error" },
                  { vi: "`complete()` đặt kết quả", en: "`complete()` sets the result" },
                ],
              },
            ],
          },
        },
        {
          id: "default-pool",
          title: { vi: "supplyAsync và ForkJoinPool.commonPool()", en: "supplyAsync and ForkJoinPool.commonPool()" },
          key: {
            vi: "Không truyền executor thì supplyAsync chạy trên ForkJoinPool.commonPool().",
            en: "Without an executor, supplyAsync runs on ForkJoinPool.commonPool().",
          },
          hook: {
            vi: "Máy 4 core: ba lời gọi HTTP chậm là chiếm hết commonPool.",
            en: "On 4 cores, three slow HTTP calls take up the whole commonPool.",
          },
          points: [
            {
              vi: "commonPool có số core trừ một thread, dùng chung cả JVM.",
              en: "commonPool has one thread fewer than the core count, shared by the whole JVM.",
            },
            {
              vi: "Thread của commonPool là daemon: JVM thoát thì việc dở mất.",
              en: "Its threads are daemon threads, so unfinished work is lost when the JVM exits.",
            },
            {
              vi: "Việc chờ I/O cần truyền executor riêng.",
              en: "For blocking I/O, pass your own executor.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "worker-1", items: [{ vi: "đang chờ HTTP", en: "waiting on HTTP" }] },
              { label: "worker-2", items: [{ vi: "đang chờ HTTP", en: "waiting on HTTP" }] },
              { label: "worker-3", items: [{ vi: "đang chờ HTTP", en: "waiting on HTTP" }] },
              { label: { vi: "Hàng đợi", en: "Queue" }, items: [{ vi: "việc 4", en: "task 4" }, { vi: "việc 5", en: "task 5" }] },
            ],
          },
        },
        {
          id: "compose",
          title: { vi: "Khác nhau giữa thenApply, thenCompose và thenCombine", en: "thenApply vs thenCompose vs thenCombine" },
          key: {
            vi: "thenApply đổi kết quả; thenCompose nối bước trả CompletableFuture; thenCombine gộp hai kết quả.",
            en: "thenApply maps the result; thenCompose chains a step returning a CompletableFuture; thenCombine merges two results.",
          },
          hook: {
            vi: "Dùng thenApply với hàm trả CompletableFuture sẽ ra `CompletableFuture<CompletableFuture<T>>`.",
            en: "Using thenApply with a function that returns a CompletableFuture gives `CompletableFuture<CompletableFuture<T>>`.",
          },
          points: [
            { vi: "thenApply giống `map`: bước sau chỉ đổi giá trị.", en: "thenApply is like `map`: the next step only transforms the value." },
            { vi: "thenCompose giống `flatMap`: bước sau cũng bất đồng bộ.", en: "thenCompose is like `flatMap`: the next step is async too." },
            { vi: "thenCombine giống `zip`: gộp hai việc độc lập.", en: "thenCombine is like `zip`: it joins two independent tasks." },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "`supplyAsync(() -> loadUser(id))` ra User", en: "`supplyAsync(() -> loadUser(id))` gives a User" },
              { vi: "`.thenCompose(u -> loadOrdersAsync(u))` ra `List<Order>`", en: "`.thenCompose(u -> loadOrdersAsync(u))` gives a `List<Order>`" },
              { vi: "`.thenApply(List::size)` ra Integer", en: "`.thenApply(List::size)` gives an Integer" },
              { vi: "`.thenCombine(scoreFuture, Profile::new)` ra Profile", en: "`.thenCombine(scoreFuture, Profile::new)` gives a Profile" },
            ],
          },
          wide: true,
        },
        {
          id: "async-suffix",
          title: { vi: "Khác nhau giữa thenApply và thenApplyAsync", en: "thenApply vs thenApplyAsync" },
          key: {
            vi: "thenApply chạy trên thread vừa xong bước trước, hoặc thread gọi nếu đã xong.",
            en: "thenApply runs on the thread that finished the previous step, or the caller if already done.",
          },
          points: [
            {
              vi: "Không truyền executor thì thenApplyAsync chạy trên commonPool.",
              en: "Without an executor, thenApplyAsync runs on commonPool.",
            },
            {
              vi: "Bước nặng hoặc chờ I/O: dùng thenApplyAsync và truyền executor.",
              en: "For a heavy or blocking step, use thenApplyAsync and pass an executor.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Thread io-1", "Thread cpu-1"],
            steps: [
              { lane: 0, text: { vi: "`loadUser()` xong", en: "`loadUser()` finishes" } },
              { lane: 0, text: { vi: "`thenApply(f)`: chạy f", en: "`thenApply(f)`: runs f" } },
              { lane: 0, text: { vi: "`thenApplyAsync(g, cpu)`: gửi g đi", en: "`thenApplyAsync(g, cpu)`: hands g over" }, to: true },
              { lane: 1, text: { vi: "chạy g", en: "runs g" } },
            ],
          },
        },
        {
          id: "all-of",
          title: { vi: "Chờ nhiều việc với allOf và anyOf", en: "Waiting for several tasks with allOf and anyOf" },
          key: {
            vi: "allOf chờ tất cả nhưng trả `CompletableFuture<Void>`, nên lấy từng kết quả bằng join().",
            en: "allOf waits for all but returns `CompletableFuture<Void>`, so read each result with join().",
          },
          hook: {
            vi: "Sau `allOf(price, stock).join()`, gọi `price.join()` có kết quả ngay vì việc đã xong.",
            en: "After `allOf(price, stock).join()`, `price.join()` returns at once because the task is done.",
          },
          points: [
            {
              vi: "allOf vẫn chờ các việc còn lại khi một việc lỗi.",
              en: "allOf still waits for the others when one task fails.",
            },
            {
              vi: "anyOf lấy việc xong đầu tiên, kể cả khi việc đó lỗi.",
              en: "anyOf takes the first task to finish, even if it failed.",
            },
            {
              vi: "Hình dưới: ba việc mất 100, 200 và 300 ms.",
              en: "The bars below use three tasks of 100, 200 and 300 ms.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Chạy lần lượt từng việc", en: "One after another" }, value: 600, show: "600 ms" },
              { label: { vi: "`allOf`: chờ việc chậm nhất", en: "`allOf`: waits for the slowest" }, value: 300, show: "300 ms" },
              { label: { vi: "`anyOf`: lấy việc nhanh nhất", en: "`anyOf`: takes the fastest" }, value: 100, show: "100 ms" },
            ],
          },
        },
        {
          id: "errors",
          title: { vi: "Bắt lỗi với exceptionally, handle và whenComplete", en: "Handling errors with exceptionally, handle and whenComplete" },
          key: {
            vi: "Khi một bước lỗi, các bước sau bị bỏ qua cho tới exceptionally hoặc handle.",
            en: "When a step fails, the following steps are skipped until exceptionally or handle.",
          },
          points: [
            {
              vi: "join() ném CompletionException, là unchecked nên không bắt buộc try/catch.",
              en: "join() throws CompletionException, which is unchecked, so try/catch is optional.",
            },
            {
              vi: "get() ném ExecutionException, là checked nên phải bắt hoặc khai báo.",
              en: "get() throws ExecutionException, which is checked, so catch or declare it.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Hàm", en: "Method" }, { vi: "Nhận", en: "Gets" }, { vi: "Đổi kết quả?", en: "Changes result?" }],
            rows: [
              ["exceptionally", { vi: "lỗi", en: "the error" }, { vi: "có: giá trị dự phòng", en: "yes: a fallback" }],
              ["handle", { vi: "kết quả hoặc lỗi", en: "result or error" }, { vi: "có", en: "yes" }],
              ["whenComplete", { vi: "kết quả hoặc lỗi", en: "result or error" }, { vi: "không: dùng để ghi log", en: "no: use it for logging" }],
            ],
          },
        },
        {
          id: "timeout",
          title: { vi: "Đặt timeout với orTimeout và completeOnTimeout", en: "Timeouts with orTimeout and completeOnTimeout" },
          key: {
            vi: "Khi quá hạn, orTimeout báo TimeoutException, còn completeOnTimeout trả giá trị dự phòng.",
            en: "When time runs out, orTimeout fails with TimeoutException and completeOnTimeout returns a fallback.",
          },
          points: [
            {
              vi: "cancel(true) cũng không interrupt thread đang chạy việc đó.",
              en: "cancel(true) doesn't interrupt the thread running it either.",
            },
            {
              vi: "Đặt thêm timeout ở HTTP client để thread được trả lại.",
              en: "Set a timeout on the HTTP client too, so the thread is freed.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Nơi gọi", en: "Caller" }, { vi: "Thread của pool", en: "Pool thread" }],
            steps: [
              { lane: 0, text: "`orTimeout(2, SECONDS)`" },
              { lane: 1, text: { vi: "gọi HTTP, chờ trả lời", en: "calls HTTP, waits for a reply" } },
              { lane: 0, text: { vi: "sau 2 giây: nhận lỗi quá hạn", en: "after 2 seconds: gets a timeout error" } },
              { lane: 1, text: { vi: "việc vẫn chạy và giữ thread", en: "the task still runs and holds the thread" }, bad: true },
            ],
          },
        },
        {
          id: "context",
          title: { vi: "Mất transaction và SecurityContext khi đổi thread", en: "Losing the transaction and SecurityContext on another thread" },
          key: {
            vi: "Transaction, SecurityContext và MDC nằm trong ThreadLocal nên không sang thread của pool.",
            en: "The transaction, SecurityContext and MDC live in ThreadLocals, so pool threads don't see them.",
          },
          points: [
            {
              vi: "DelegatingSecurityContextExecutor chép SecurityContext sang thread của pool.",
              en: "DelegatingSecurityContextExecutor copies the SecurityContext to pool threads.",
            },
            {
              vi: "Với MDC, chép bằng TaskDecorator hoặc truyền giá trị qua tham số.",
              en: "For MDC, copy it with a TaskDecorator or pass the values as arguments.",
            },
            {
              vi: "Method `@Async` không nằm trong transaction của nơi gọi.",
              en: "An `@Async` method doesn't join its caller's transaction.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Thread xử lý request", en: "Request thread" }, items: ["transaction", "SecurityContext", "MDC"] },
              { label: { vi: "Thread của pool", en: "Pool thread" }, items: [] },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "CompletableFuture hơn Future ở đâu?",
            en: "What does CompletableFuture add over Future?",
          },
          a: {
            vi: "Future chỉ lấy kết quả bằng get(), và get() chặn thread. CompletableFuture cho em nối bước tiếp theo, gộp nhiều việc, bắt lỗi và đặt timeout mà thread không phải đứng chờ.",
            en: "With Future you get the result through get(), which blocks the thread. CompletableFuture lets me chain steps, combine tasks, handle errors and set timeouts without a thread waiting.",
          },
          question: { topic: "concurrency", slug: "completablefuture-vs-future" },
        },
        {
          q: {
            vi: "Gọi song song ba service có timeout thế nào?",
            en: "How do you call three services in parallel with a timeout?",
          },
          a: {
            vi: "Em gọi supplyAsync ba lần với executor riêng, gắn orTimeout cho từng cái, rồi allOf(...).join() và lấy từng kết quả. Service nào không bắt buộc thì em dùng completeOnTimeout để có giá trị dự phòng.",
            en: "I call supplyAsync three times on my own executor, add orTimeout to each, then allOf(...).join() and read each result. For an optional service I use completeOnTimeout with a fallback value.",
          },
          question: { topic: "concurrency", slug: "completablefuture-parallel-calls-timeout" },
        },
        {
          q: {
            vi: "thenApply khác thenApplyAsync thế nào?",
            en: "How does thenApply differ from thenApplyAsync?",
          },
          a: {
            vi: "thenApply thường chạy ngay trên thread vừa xong bước trước. thenApplyAsync gửi bước đó sang executor, mặc định là commonPool, nên em dùng nó khi bước sau nặng hoặc chờ I/O và luôn truyền executor riêng.",
            en: "thenApply usually runs right on the thread that finished the previous step. thenApplyAsync submits the step to an executor, commonPool by default, so I use it for heavy or blocking steps and always pass my own executor.",
          },
        },
      ],
      recall: [
        { vi: "Không truyền executor thì supplyAsync dùng commonPool.", en: "Without an executor, supplyAsync uses commonPool." },
        { vi: "Việc chờ I/O thì truyền executor riêng.", en: "For blocking I/O, pass your own executor." },
        { vi: "thenCompose giống flatMap, thenCombine gộp hai kết quả.", en: "thenCompose is like flatMap; thenCombine merges two results." },
        { vi: "thenApply chạy trên thread vừa xong bước trước.", en: "thenApply runs on the thread that finished the previous step." },
        { vi: "Chờ bằng allOf rồi join() từng cái.", en: "Wait with allOf, then join() each one." },
        { vi: "orTimeout không dừng việc đang chạy bên dưới.", en: "orTimeout doesn't stop the task that is running." },
      ],
    },
    {
      id: "virtual-threads",
      title: { vi: "Virtual thread", en: "Virtual threads" },
      topics: ["concurrency", "jvm"],
      picture: "java",
      blocks: [
        {
          id: "what",
          title: { vi: "Khác nhau giữa virtual thread và platform thread", en: "Virtual thread vs platform thread" },
          key: {
            vi: "Virtual thread là thread nhẹ do JVM lập lịch trên một số ít carrier thread.",
            en: "A virtual thread is a lightweight thread that the JVM schedules onto a few carrier threads.",
          },
          points: [
            {
              vi: "Virtual thread chính thức từ Java 21 (JEP 444).",
              en: "Virtual threads have been final since Java 21 (JEP 444).",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Platform thread",
                items: [
                  { vi: "Gắn với một thread OS suốt đời", en: "Tied to one OS thread for life" },
                  { vi: "Stack dành sẵn, khoảng 1 MB", en: "Stack reserved upfront, about 1 MB" },
                  { vi: "Vài nghìn thread", en: "Thousands of threads" },
                ],
              },
              {
                name: "Virtual thread",
                items: [
                  { vi: "Chỉ giữ carrier lúc đang chạy", en: "Holds a carrier only while running" },
                  { vi: "Stack trên heap, co giãn được", en: "Stack on the heap, resizable" },
                  { vi: "Hàng triệu thread", en: "Millions of threads" },
                ],
              },
            ],
          },
        },
        {
          id: "unmount",
          title: { vi: "Mount và unmount virtual thread khi chờ I/O", en: "Mounting and unmounting around blocking I/O" },
          key: {
            vi: "Virtual thread chờ I/O mạng thì rời carrier, nên carrier chạy được virtual thread khác.",
            en: "A virtual thread waiting on network I/O leaves its carrier, which can then run another one.",
          },
          points: [
            {
              vi: "Carrier thuộc một ForkJoinPool riêng, mặc định bằng số core.",
              en: "Carriers belong to a dedicated ForkJoinPool, sized to the core count by default.",
            },
            {
              vi: "I/O xong, virtual thread mount lại trên carrier bất kỳ.",
              en: "When the I/O is ready, the virtual thread mounts on any carrier.",
            },
            {
              vi: "Đọc ghi file thường vẫn giữ carrier, khác với I/O mạng.",
              en: "File reads and writes usually keep the carrier, unlike network I/O.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Virtual thread A", "Virtual thread B"],
            steps: [
              { lane: 0, text: { vi: "mount lên carrier 1", en: "mounts on carrier 1" } },
              { lane: 0, text: { vi: "chờ I/O: nhả carrier 1", en: "waits for I/O: frees carrier 1" }, to: true },
              { lane: 1, text: { vi: "mount lên carrier 1", en: "mounts on carrier 1" } },
              { lane: 0, text: { vi: "I/O xong: mount lên carrier 2", en: "I/O is ready: mounts on carrier 2" } },
            ],
          },
          wide: true,
        },
        {
          id: "create",
          title: { vi: "Tạo virtual thread trong Java và Spring Boot", en: "Creating virtual threads in Java and Spring Boot" },
          key: {
            vi: "Mỗi việc chạy trên một virtual thread mới, không đưa virtual thread vào pool.",
            en: "Run each task on a new virtual thread, and don't pool virtual threads.",
          },
          hook: {
            vi: "Muốn giới hạn số việc chạy cùng lúc thì dùng Semaphore, không dùng pool.",
            en: "To limit how many tasks run at once, use a Semaphore, not a pool.",
          },
          points: [
            {
              vi: "Đặt executor trong try-with-resources: `close()` chờ mọi việc xong.",
              en: "Put the executor in try-with-resources: `close()` waits for every task.",
            },
            {
              vi: "`spring.threads.virtual.enabled` cho Tomcat chạy mỗi request trên virtual thread.",
              en: "`spring.threads.virtual.enabled` makes Tomcat run each request on a virtual thread.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "Thread.ofVirtual().start(task);" },
              { code: "Executors.newVirtualThreadPerTaskExecutor()" },
              { code: "spring.threads.virtual.enabled=true", note: { vi: "có từ Spring Boot 3.2", en: "since Spring Boot 3.2" } },
            ],
          },
        },
        {
          id: "when",
          title: { vi: "Loại việc phù hợp với virtual thread", en: "Workloads that suit virtual threads" },
          key: {
            vi: "Virtual thread tăng số request phục vụ cùng lúc, không làm code tính toán nhanh hơn.",
            en: "Virtual threads let you serve more requests at once; they don't speed up CPU-bound code.",
          },
          hook: {
            vi: "Một request chậm vì câu query chậm thì đổi sang virtual thread vẫn chậm như cũ.",
            en: "A request that is slow because of a slow query stays just as slow on a virtual thread.",
          },
          points: [
            { vi: "Request chờ DB, gọi HTTP: nên dùng virtual thread.", en: "Requests waiting on a DB or HTTP call: use virtual threads." },
            { vi: "Tính toán nặng: dùng pool có số thread bằng số core.", en: "Heavy computation: use a pool sized to the cores." },
            { vi: "Hình dưới: giới hạn mặc định của Tomcat trong Spring Boot.", en: "The bars below show Tomcat's default limits in Spring Boot." },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Platform thread: số request (`threads.max`)", en: "Platform threads: requests (`threads.max`)" }, value: 200, show: "200" },
              { label: { vi: "Virtual thread: số kết nối (`max-connections`)", en: "Virtual threads: connections (`max-connections`)" }, value: 8192, show: "8192" },
            ],
          },
        },
        {
          id: "limit",
          title: { vi: "Giới hạn số lời gọi cùng lúc bằng Semaphore", en: "Limiting concurrent calls with a Semaphore" },
          key: {
            vi: "Virtual thread rất nhiều nhưng DB và API ngoài có hạn, nên giới hạn bằng Semaphore.",
            en: "Virtual threads are plentiful but DBs and external APIs aren't, so limit calls with a Semaphore.",
          },
          hook: {
            vi: "vt-4 và vt-5 không giữ carrier trong lúc chờ permit.",
            en: "vt-4 and vt-5 hold no carrier while they wait for a permit.",
          },
          points: [
            {
              vi: "Pool kết nối DB thường cạn trước, virtual thread phải chờ connection.",
              en: "The DB connection pool usually runs out first, and virtual threads wait for a connection.",
            },
            {
              vi: "Chọn số permit theo mức API ngoài chịu được.",
              en: "Set the number of permits to what the external API can handle.",
            },
            {
              vi: "Gọi `release()` trong `finally` để luôn trả permit.",
              en: "Call `release()` in `finally` so the permit always comes back.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "`new Semaphore(3)`", items: ["vt-1", "vt-2", "vt-3"] },
              { label: { vi: "Chờ `acquire()`", en: "Waiting in `acquire()`" }, items: ["vt-4", "vt-5"] },
            ],
          },
        },
        {
          id: "pinning",
          title: { vi: "Pinning virtual thread và JEP 491", en: "Virtual thread pinning and JEP 491" },
          key: {
            vi: "Pinning là virtual thread bị chặn mà không nhả carrier, nên carrier cũng phải chờ.",
            en: "Pinning is when a virtual thread blocks without releasing its carrier, so the carrier waits too.",
          },
          points: [
            {
              vi: "Tìm chỗ bị pin bằng sự kiện JFR `jdk.VirtualThreadPinned`.",
              en: "Find pinned code with the JFR event `jdk.VirtualThreadPinned`.",
            },
            {
              vi: "Còn dùng JDK 21: đổi synchronized quanh I/O sang ReentrantLock.",
              en: "Still on JDK 21: replace synchronized around I/O with ReentrantLock.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Bị chặn khi đang ở trong", en: "Blocking while inside" }, "JDK 21–23", "JDK 24+ (JEP 491)"],
            rows: [
              ["synchronized, Object.wait()", "pin", { vi: "không còn pin", en: "no longer pins" }],
              [{ vi: "code native gọi ngược lại Java", en: "native code calling back into Java" }, "pin", { vi: "vẫn pin", en: "still pins" }],
              [{ vi: "khối static khởi tạo class", en: "a static class initializer" }, "pin", { vi: "vẫn pin", en: "still pins" }],
            ],
          },
        },
        {
          id: "scoped-value",
          title: { vi: "Khác nhau giữa ThreadLocal và ScopedValue", en: "ThreadLocal vs ScopedValue" },
          key: {
            vi: "ScopedValue chỉ đọc và tự hết hạn theo phạm vi, hợp với nhiều virtual thread.",
            en: "ScopedValue is read-only and ends with its scope, which suits large numbers of virtual threads.",
          },
          points: [
            {
              vi: "ScopedValue chính thức từ Java 25 (JEP 506).",
              en: "ScopedValue is final since Java 25 (JEP 506).",
            },
            {
              vi: "Gán giá trị: `ScopedValue.where(USER, user).run(() -> handle())`",
              en: "Bind a value: `ScopedValue.where(USER, user).run(() -> handle())`",
            },
            {
              vi: "Đừng cache object đắt trong ThreadLocal vì virtual thread không dùng lại.",
              en: "Don't cache costly objects in ThreadLocal, because virtual threads aren't reused.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "ThreadLocal",
                items: [
                  { vi: "`set()` đổi được ở bất kỳ đâu", en: "`set()` can change it anywhere" },
                  { vi: "Giữ giá trị tới khi `remove()`", en: "Keeps the value until `remove()`" },
                  { vi: "Mỗi thread giữ một bản", en: "Each thread keeps its own copy" },
                  { vi: "Chưa gán: `get()` trả null", en: "Not set: `get()` returns null" },
                ],
              },
              {
                name: "ScopedValue",
                items: [
                  { vi: "Không có `set()`", en: "Has no `set()`" },
                  { vi: "Tự hết khi `run()` kết thúc", en: "Ends when `run()` returns" },
                  { vi: "Chỉ đọc trong `run()`", en: "Readable only in `run()`" },
                  { vi: "Chưa gán: `get()` báo lỗi", en: "Not bound: `get()` throws" },
                ],
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Virtual thread giải quyết vấn đề gì?",
            en: "What problem do virtual threads solve?",
          },
          a: {
            vi: "Mỗi platform thread chiếm một thread hệ điều hành, nên server chờ I/O nhiều sẽ hết thread trước khi hết CPU. Virtual thread rời carrier khi chờ, nên em vẫn viết code tuần tự mà phục vụ được nhiều request hơn.",
            en: "Each platform thread takes an OS thread, so a server that mostly waits on I/O runs out of threads before CPU. Virtual threads leave the carrier while waiting, so I keep writing sequential code and serve more requests.",
          },
          question: { topic: "concurrency", slug: "java-virtual-threads" },
        },
        {
          q: {
            vi: "Pinning là gì, JDK 24 sửa được đến đâu?",
            en: "What is pinning, and how much did JDK 24 fix?",
          },
          a: {
            vi: "Pinning là virtual thread bị chặn mà không nhả được carrier. JDK 24 với JEP 491 đã hết pin khi chặn trong synchronized; còn chặn khi có code native trên stack hoặc đang khởi tạo class thì vẫn pin.",
            en: "Pinning is when a virtual thread blocks and can't release its carrier. JDK 24, through JEP 491, no longer pins inside synchronized; blocking with native code on the stack or during class initialization still pins.",
          },
          question: { topic: "concurrency", slug: "virtual-thread-pinning-jep-491" },
        },
        {
          q: {
            vi: "ScopedValue hơn ThreadLocal ở đâu?",
            en: "Why ScopedValue over ThreadLocal?",
          },
          a: {
            vi: "ScopedValue không có hàm set, chỉ có giá trị trong phạm vi của run() và tự hết khi ra ngoài, nên không có chuyện quên remove(). ThreadLocal sửa được ở bất kỳ đâu và giữ giá trị tới khi thread kết thúc hoặc gọi remove().",
            en: "ScopedValue has no setter, is bound only inside run() and ends when run() returns, so there is no remove() to forget. A ThreadLocal can be changed anywhere and keeps its value until the thread ends or you call remove().",
          },
          question: { topic: "concurrency", slug: "scopedvalue-vs-threadlocal" },
        },
      ],
      recall: [
        { vi: "Virtual thread chính thức từ Java 21.", en: "Virtual threads: final since Java 21." },
        { vi: "Virtual thread chờ I/O mạng thì nhả carrier.", en: "A virtual thread waiting on network I/O frees its carrier." },
        { vi: "Tạo virtual thread mới cho mỗi việc, không pool.", en: "Create a new virtual thread per task; don't pool them." },
        { vi: "Virtual thread không làm việc tính toán nhanh hơn.", en: "Virtual threads don't make CPU-bound work faster." },
        { vi: "Từ JDK 24, synchronized không còn gây pinning.", en: "Since JDK 24, synchronized no longer causes pinning." },
        { vi: "Giới hạn lời gọi API ngoài bằng Semaphore.", en: "Limit external API calls with a Semaphore." },
      ],
    },
  ],
};
