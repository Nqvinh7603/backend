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
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Riêng", en: "Own" }, { vi: "Chung", en: "Shared" }],
            rows: [
              ["Process", { vi: "bộ nhớ, tài nguyên", en: "memory, resources" }, { vi: "gần như không", en: "almost nothing" }],
              ["Thread", "stack, program counter", { vi: "heap, biến static", en: "heap, static fields" }],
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
            kind: "code",
            lines: [
              { code: "Thread t = new Thread(() -> work());" },
              { code: "t.start();", note: { vi: "chạy trên thread mới", en: "runs on a new thread" } },
              { code: "t.run();", note: { vi: "sai: vẫn chạy trên thread hiện tại", en: "wrong: still the current thread" } },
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
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Trạng thái", en: "State" },
              { vi: "Khi nào", en: "When" },
            ],
            rows: [
              ["RUNNABLE", { vi: "đang chạy, chờ CPU, hoặc platform thread đang chờ I/O", en: "running, waiting for CPU, or a platform thread blocked on I/O" }],
              ["BLOCKED", { vi: "chờ vào synchronized", en: "waiting to enter synchronized" }],
              ["WAITING", "wait(), join(), park()"],
              ["TIMED_WAITING", "sleep(ms), wait(ms), join(ms)"],
            ],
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
              vi: "Thread đang sleep() sẽ nhận InterruptedException và cờ bị xoá.",
              en: "A thread in sleep() gets an InterruptedException and its flag is cleared.",
            },
            {
              vi: "Bắt được thì bật lại cờ hoặc ném tiếp, đừng bỏ qua.",
              en: "When you catch it, restore the flag or rethrow; never ignore it.",
            },
            {
              vi: "Vòng lặp tính toán phải tự kiểm tra `isInterrupted()`.",
              en: "A compute loop has to check `isInterrupted()` itself.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "} catch (InterruptedException e) {" },
              {
                code: "  Thread.currentThread().interrupt();",
                note: { vi: "bật lại cờ", en: "restore the flag" },
              },
              { code: "}" },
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
              vi: "JVM thoát là daemon dừng ngay, khối `finally` có thể không chạy.",
              en: "Daemon threads stop abruptly at JVM exit, so `finally` may not run.",
            },
            {
              vi: "Phải gọi setDaemon(true) trước start(), nếu không sẽ ném exception.",
              en: "Call setDaemon(true) before start(), or it throws an exception.",
            },
            {
              vi: "Virtual thread luôn là daemon, setDaemon(false) sẽ ném exception.",
              en: "Virtual threads are always daemon; setDaemon(false) throws an exception.",
            },
          ],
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
        },
        {
          id: "threadlocal",
          title: { vi: "ThreadLocal trong thread pool", en: "ThreadLocal in a thread pool" },
          key: {
            vi: "ThreadLocal cho mỗi thread một giá trị riêng của cùng một biến.",
            en: "ThreadLocal gives each thread its own value of the same variable.",
          },
          points: [
            {
              vi: "Thread trong pool được dùng lại, nên gọi remove() trong `finally`.",
              en: "Pool threads are reused, so call remove() in `finally`.",
            },
            {
              vi: "Quên remove() thì rò bộ nhớ và lộ dữ liệu request trước.",
              en: "Without remove() you leak memory and expose the previous request's data.",
            },
            {
              vi: "Transaction của Spring, SecurityContext và MDC đều dựa trên ThreadLocal.",
              en: "Spring transactions, SecurityContext and MDC all rely on ThreadLocal.",
            },
          ],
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
              vi: "Hai method synchronized của cùng object chặn nhau vì chung `this`.",
              en: "Two synchronized methods of one object block each other: both lock `this`.",
            },
            {
              vi: "Khoá trên object `private final`; String có thể bị nơi khác khoá.",
              en: "Lock on a `private final` object; other code may lock the same String.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Viết", en: "Form" },
              { vi: "Khoá trên", en: "Locks on" },
            ],
            rows: [
              [{ vi: "method thường", en: "instance method" }, "this"],
              [{ vi: "method static", en: "static method" }, "Foo.class"],
              ["synchronized (lock) { … }", "lock"],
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
          points: [
            {
              vi: "Số lần đếm về 0 thì khoá mới được nhả.",
              en: "The lock is released only when the count returns to 0.",
            },
            {
              vi: "ReentrantLock cũng vậy: unlock() phải đủ số lần lock().",
              en: "ReentrantLock works the same way: each lock() needs its own unlock().",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "synchronized void a() { b(); }",
                note: { vi: "đang giữ this", en: "holds this" },
              },
              {
                code: "synchronized void b() { }",
                note: { vi: "vào lại, không tự deadlock", en: "re-enters, no self-deadlock" },
              },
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
          points: [
            {
              vi: "Thiếu quan hệ này, thread khác có thể đọc giá trị cũ.",
              en: "Without it, another thread may read a stale value.",
            },
            {
              vi: "Tính bắc cầu: ghi biến thường trước biến volatile cũng được thấy.",
              en: "It is transitive: plain writes made before a volatile write are visible too.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Luật", en: "Rule" }, { vi: "Trước", en: "Before" }, { vi: "Sau", en: "After" }],
            rows: [
              ["Monitor", { vi: "nhả khoá", en: "unlock" }, { vi: "lần khoá sau, cùng object", en: "a later lock, same object" }],
              ["volatile", { vi: "ghi biến", en: "a write" }, { vi: "lần đọc sau, cùng biến", en: "a later read, same field" }],
              ["start()", { vi: "gọi t.start()", en: "calling t.start()" }, { vi: "code trong t", en: "code in t" }],
              ["join()", { vi: "code trong t", en: "code in t" }, { vi: "t.join() trả về", en: "t.join() returns" }],
            ],
          },
        },
        {
          id: "volatile",
          title: { vi: "Biến volatile làm cờ dừng thread", en: "A volatile field as a stop flag" },
          key: {
            vi: "volatile đảm bảo tính nhìn thấy và thứ tự, nhưng không làm count++ nguyên tử.",
            en: "volatile guarantees visibility and ordering, but it doesn't make count++ atomic.",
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
            kind: "code",
            lines: [
              {
                code: "volatile boolean running = true;",
                note: { vi: "đúng: cờ dừng thread", en: "correct: a stop flag" },
              },
              {
                code: "volatile int count; count++;",
                note: { vi: "sai: vẫn mất lần cộng", en: "wrong: still loses increments" },
              },
            ],
          },
        },
        {
          id: "atomic",
          title: { vi: "AtomicInteger và CAS (compare-and-swap)", en: "AtomicInteger and CAS (compare-and-swap)" },
          key: {
            vi: "AtomicInteger dùng CAS: giá trị chưa đổi thì ghi, đã đổi thì đọc lại và thử.",
            en: "AtomicInteger uses CAS: it writes if the value is unchanged, otherwise rereads and retries.",
          },
          points: [
            {
              vi: "Rất nhiều thread cùng đếm thì LongAdder nhanh hơn AtomicLong.",
              en: "When many threads count at once, LongAdder is faster than AtomicLong.",
            },
            {
              vi: "Lỗi ABA: giá trị đổi rồi về cũ, dùng AtomicStampedReference.",
              en: "ABA problem: a value changes and changes back; use AtomicStampedReference.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "counter.incrementAndGet();",
                note: { vi: "cộng 1 nguyên tử", en: "atomic increment" },
              },
              {
                code: "map.merge(key, 1, Integer::sum);",
                note: {
                  vi: "đếm theo key (ConcurrentHashMap)",
                  en: "count per key (ConcurrentHashMap)",
                },
              },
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
          points: [
            {
              vi: "Cả hai đều tái nhập được và đảm bảo happens-before.",
              en: "Both are reentrant and both guarantee happens-before.",
            },
            {
              vi: "ReentrantLock tạo được nhiều Condition; synchronized chỉ có một hàng chờ.",
              en: "ReentrantLock can have several Conditions; synchronized has a single wait set.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "lock.lock();" },
              { code: "try { work(); }" },
              {
                code: "finally { lock.unlock(); }",
                note: { vi: "thiếu dòng này thì khoá không được nhả", en: "without this the lock is never released" },
              },
            ],
          },
        },
        {
          id: "dcl",
          title: { vi: "volatile trong double-checked locking", en: "volatile in double-checked locking" },
          key: {
            vi: "Thiếu volatile trong double-checked locking, thread khác có thể thấy object chưa khởi tạo xong.",
            en: "Without volatile in double-checked locking, another thread may see a partly constructed object.",
          },
          points: [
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
            kind: "code",
            lines: [
              {
                code: "private static volatile Foo instance;",
                note: { vi: "bắt buộc volatile", en: "volatile is required" },
              },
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
              "submit(task)",
              { vi: "việc vào hàng đợi", en: "task is queued" },
              { vi: "worker rảnh lấy việc", en: "a free worker takes it" },
              { vi: "worker chạy việc", en: "the worker runs it" },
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
              vi: "Thread vượt core tự kết thúc khi rảnh quá keepAliveTime.",
              en: "Threads above core end after being idle longer than keepAliveTime.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "chưa đủ core: tạo thread", en: "below core: add a thread" },
              { vi: "đủ core: vào hàng đợi", en: "at core: queue it" },
              { vi: "hàng đợi đầy: tăng tới max", en: "queue full: grow to max" },
              { vi: "đã tới max: từ chối", en: "at max: reject" },
            ],
          },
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
              vi: "Production nên tự tạo ThreadPoolExecutor với hàng đợi có giới hạn.",
              en: "In production, create a ThreadPoolExecutor with a bounded queue.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Không giới hạn", en: "Unbounded" }, { vi: "Rủi ro", en: "Risk" }],
            rows: [
              ["newFixedThreadPool", { vi: "hàng đợi", en: "queue" }, { vi: "việc dồn lại, hết heap", en: "tasks pile up, heap runs out" }],
              ["newSingleThreadExecutor", { vi: "hàng đợi", en: "queue" }, { vi: "việc dồn lại, hết heap", en: "tasks pile up, heap runs out" }],
              ["newCachedThreadPool", { vi: "số thread", en: "thread count" }, { vi: "tạo hàng nghìn thread", en: "thousands of threads" }],
            ],
          },
        },
        {
          id: "rejection",
          title: { vi: "RejectedExecutionHandler khi pool đầy", en: "RejectedExecutionHandler when the pool is full" },
          key: {
            vi: "Khi pool đầy, RejectedExecutionHandler xử lý việc mới; mặc định là AbortPolicy ném exception.",
            en: "When the pool is full, a RejectedExecutionHandler handles new tasks; the default AbortPolicy throws.",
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
              [
                "AbortPolicy",
                {
                  vi: "ném RejectedExecutionException (mặc định)",
                  en: "throws RejectedExecutionException (default)",
                },
              ],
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
              vi: "Ví dụ 8 core, chờ 90 ms, tính 10 ms: 80 thread.",
              en: "Example: 8 cores, 90 ms waiting, 10 ms computing gives 80 threads.",
            },
            {
              vi: "Việc nào cũng gọi DB thì thread thừa chỉ chờ connection.",
              en: "If every task uses the DB, extra threads just wait for a connection.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "threads = cores * (1 + wait / compute)",
                note: { vi: "số ban đầu, sau đó load test để chỉnh", en: "a first guess, then tune with a load test" },
              },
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
              vi: "Với execute(), pool tạo worker mới, lỗi tới UncaughtExceptionHandler.",
              en: "With execute(), the pool adds a new worker and the UncaughtExceptionHandler gets the error.",
            },
            {
              vi: "scheduleAtFixedRate dừng hẳn sau lần chạy đầu tiên ném exception.",
              en: "scheduleAtFixedRate stops for good after the first run that throws.",
            },
          ],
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
              vi: "Từ Java 19, close() gọi shutdown() và chờ mọi việc xong.",
              en: "Since Java 19, close() calls shutdown() and waits for every task.",
            },
            {
              vi: "shutdownNow() không dừng được việc bỏ qua interrupt.",
              en: "shutdownNow() can't stop a task that ignores interrupts.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "pool.shutdown();" },
              {
                code: "if (!pool.awaitTermination(30, SECONDS)) pool.shutdownNow();",
                note: { vi: "chờ tối đa 30 giây", en: "waits at most 30 seconds" },
              },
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
          points: [
            {
              vi: "CompletableFuture tự đặt kết quả được bằng complete(), Future thì không.",
              en: "You can set a CompletableFuture's result with complete(); Future has no such method.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "supplyAsync(() -> loadUser(id), ioPool)" },
              { code: "  .thenApply(User::name)" },
              { code: "  .thenAccept(log::info);" },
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
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Hàm", en: "Method" }, { vi: "Giống", en: "Like" }, { vi: "Dùng khi", en: "Use when" }],
            rows: [
              ["thenApply", "map", { vi: "bước sau chỉ đổi giá trị", en: "the next step only transforms the value" }],
              ["thenCompose", "flatMap", { vi: "bước sau cũng bất đồng bộ", en: "the next step is async too" }],
              ["thenCombine", "zip", { vi: "cần kết quả của hai việc độc lập", en: "you need two independent results" }],
            ],
          },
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
              vi: "Bước nặng hoặc chờ I/O: dùng thenApplyAsync và truyền executor.",
              en: "For a heavy or blocking step, use thenApplyAsync and pass an executor.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Chạy trên", en: "Runs on" }],
            rows: [
              ["thenApply(f)", { vi: "thread xong bước trước, hoặc thread gọi", en: "the thread that finished the previous step, or the caller" }],
              ["thenApplyAsync(f)", { vi: "pool mặc định (commonPool)", en: "default pool (commonPool)" }],
              ["thenApplyAsync(f, ex)", "ex"],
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
          points: [
            {
              vi: "allOf vẫn chờ các việc còn lại khi một việc lỗi.",
              en: "allOf still waits for the others when one task fails.",
            },
            {
              vi: "anyOf lấy việc xong đầu tiên, kể cả khi việc đó lỗi.",
              en: "anyOf takes the first task to finish, even if it failed.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "CompletableFuture.allOf(price, stock).join();" },
              {
                code: "return new View(price.join(), stock.join());",
                note: { vi: "đã xong nên không phải chờ", en: "already done, so no waiting" },
              },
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
              vi: "Quá hạn rồi, việc bên dưới vẫn chạy và giữ thread.",
              en: "After the timeout, the underlying task keeps running and holding its thread.",
            },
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
            kind: "code",
            lines: [
              { code: "cf.orTimeout(2, SECONDS)", note: "TimeoutException" },
              {
                code: "cf.completeOnTimeout(List.of(), 2, SECONDS)",
                note: { vi: "giá trị dự phòng", en: "fallback value" },
              },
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
            kind: "table",
            head: ["", "Platform", "Virtual"],
            rows: [
              [{ vi: "Gắn với", en: "Backed by" }, { vi: "1 thread OS, suốt đời", en: "1 OS thread, for life" }, { vi: "carrier, chỉ lúc chạy", en: "a carrier, only while running" }],
              ["Stack", { vi: "cấp sẵn (~1 MB)", en: "reserved upfront (~1 MB)" }, { vi: "trên heap, co giãn", en: "on the heap, resizable" }],
              [{ vi: "Số lượng", en: "How many" }, { vi: "vài nghìn", en: "thousands" }, { vi: "hàng triệu", en: "millions" }],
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
              vi: "Đọc ghi file thường vẫn giữ carrier, khác với I/O mạng.",
              en: "File reads and writes usually keep the carrier, unlike network I/O.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "mount: chạy trên carrier", en: "mount: run on a carrier" },
              { vi: "chờ I/O: unmount", en: "wait for I/O: unmount" },
              { vi: "I/O xong", en: "I/O is ready" },
              { vi: "mount lại trên carrier bất kỳ", en: "mount again on any carrier" },
            ],
          },
        },
        {
          id: "create",
          title: { vi: "Tạo virtual thread trong Java và Spring Boot", en: "Creating virtual threads in Java and Spring Boot" },
          key: {
            vi: "Mỗi việc chạy trên một virtual thread mới, không đưa virtual thread vào pool.",
            en: "Run each task on a new virtual thread, and don't pool virtual threads.",
          },
          points: [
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
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Loại việc", en: "Workload" },
              { vi: "Có nên dùng", en: "Use them?" },
            ],
            rows: [
              [{ vi: "request chờ DB, gọi HTTP", en: "requests waiting on a DB or HTTP call" }, { vi: "nên dùng", en: "yes" }],
              [{ vi: "tính toán nặng", en: "heavy computation" }, { vi: "không: dùng pool bằng số core", en: "no: use a pool sized to the cores" }],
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
          points: [
            {
              vi: "Pool kết nối DB thường cạn trước, virtual thread phải chờ connection.",
              en: "The DB connection pool usually runs out first, and virtual threads wait for a connection.",
            },
            {
              vi: "Chọn số permit theo mức API ngoài chịu được.",
              en: "Set the number of permits to what the external API can handle.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "Semaphore permits = new Semaphore(20);" },
              { code: "permits.acquire(); try { callApi(); } finally { permits.release(); }" },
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
              vi: "ThreadLocal vẫn chạy trên virtual thread, nhưng mỗi thread một bản.",
              en: "ThreadLocal still works on virtual threads, but each thread keeps a copy.",
            },
            {
              vi: "Đừng cache object đắt trong ThreadLocal vì virtual thread không dùng lại.",
              en: "Don't cache costly objects in ThreadLocal, because virtual threads aren't reused.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "static final ScopedValue<User> USER = ScopedValue.newInstance();" },
              {
                code: "ScopedValue.where(USER, user).run(() -> handle());",
                note: { vi: "chỉ đọc được bên trong run()", en: "readable only inside run()" },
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
