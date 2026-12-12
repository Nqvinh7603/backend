import type { Notebook } from "../types";

// Sổ tay Java concurrency: thread, synchronized và volatile, executor, CompletableFuture, virtual thread. Theo Java 21/25.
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
      title: { vi: "Thread", en: "Threads" },
      topics: ["concurrency"],
      blocks: [
        {
          id: "process-thread",
          title: { vi: "Process và thread", en: "Process vs thread" },
          key: {
            vi: "Các thread trong một process chung heap, mỗi thread một stack riêng.",
            en: "Threads in one process share the heap; each has its own stack.",
          },
          hook: {
            vi: "Chung heap: trao đổi rẻ, nhưng dễ giẫm chân nhau.",
            en: "Shared heap: cheap to share, easy to collide.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Riêng", en: "Own" }, { vi: "Chung", en: "Shared" }],
            rows: [
              ["Process", { vi: "bộ nhớ, tài nguyên", en: "memory, resources" }, { vi: "gần như không", en: "almost nothing" }],
              ["Thread", { vi: "stack, PC", en: "stack, PC" }, { vi: "heap, biến static", en: "heap, static fields" }],
            ],
          },
        },
        {
          id: "start-run",
          title: "start() vs run()",
          key: {
            vi: "start() tạo thread mới; gọi run() chỉ chạy trên thread hiện tại.",
            en: "start() spawns a new thread; calling run() runs on the current one.",
          },
          points: [
            {
              vi: "Gọi start() lần hai: IllegalThreadStateException.",
              en: "Calling start() twice: IllegalThreadStateException.",
            },
            {
              vi: "Thực tế dùng executor, ít khi `new Thread`.",
              en: "In practice use an executor, rarely `new Thread`.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "Thread t = new Thread(() -> work());" },
              { code: "t.start();", note: { vi: "thread mới", en: "new thread" } },
              { code: "t.run();", note: { vi: "cùng thread: sai", en: "same thread: wrong" } },
            ],
          },
        },
        {
          id: "states",
          title: { vi: "Vòng đời thread", en: "Thread lifecycle" },
          key: {
            vi: "Sáu trạng thái: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED.",
            en: "Six states: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED.",
          },
          hook: {
            vi: "BLOCKED chỉ là chờ monitor; chờ Lock là WAITING.",
            en: "BLOCKED means waiting for a monitor; waiting on a Lock is WAITING.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Trạng thái", en: "State" },
              { vi: "Khi nào", en: "When" },
            ],
            rows: [
              ["RUNNABLE", { vi: "đang chạy, chờ CPU, cả khi chặn I/O", en: "running, ready, even blocked on I/O" }],
              ["BLOCKED", { vi: "chờ vào synchronized", en: "waiting to enter synchronized" }],
              ["WAITING", "wait(), join(), park()"],
              ["TIMED_WAITING", "sleep(ms), wait(ms), join(ms)"],
            ],
          },
        },
        {
          id: "race",
          title: "Race condition",
          key: {
            vi: "`count++` là đọc, cộng, ghi: hai thread chạy cùng lúc thì mất lượt cộng.",
            en: "`count++` is read, add, write: two threads at once lose increments.",
          },
          points: [
            {
              vi: "Sửa: synchronized, AtomicInteger, hoặc đừng chia sẻ.",
              en: "Fix: synchronized, AtomicInteger, or don't share.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "A đọc 5", en: "A reads 5" },
              { vi: "B đọc 5", en: "B reads 5" },
              { vi: "A ghi 6", en: "A writes 6" },
              { vi: "B ghi 6: mất một lượt", en: "B writes 6: one lost" },
            ],
          },
        },
        {
          id: "interrupt",
          title: "Interrupt",
          key: {
            vi: "interrupt() chỉ bật cờ nhờ dừng; thread phải tự kiểm và tự thoát.",
            en: "interrupt() only sets a please-stop flag; the thread must check it and exit.",
          },
          points: [
            {
              vi: "Khi ném InterruptedException, cờ đã bị xoá.",
              en: "When InterruptedException is thrown, the flag is cleared.",
            },
            {
              vi: "Đừng nuốt im lặng: bật lại cờ hoặc ném tiếp.",
              en: "Never swallow it: restore the flag or rethrow.",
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
          title: "Daemon thread",
          key: {
            vi: "JVM thoát khi chỉ còn daemon thread; thread thường giữ JVM sống.",
            en: "The JVM exits when only daemon threads remain; normal threads keep it alive.",
          },
          points: [
            {
              vi: "Daemon bị cắt ngang, `finally` có thể không chạy.",
              en: "Daemons are cut off; `finally` may never run.",
            },
            {
              vi: "Gọi setDaemon(true) trước start().",
              en: "Call setDaemon(true) before start().",
            },
            {
              vi: "Virtual thread luôn là daemon.",
              en: "Virtual threads are always daemon.",
            },
          ],
        },
        {
          id: "deadlock",
          title: "Deadlock",
          key: {
            vi: "Hai thread giữ khoá và chờ khoá của nhau: treo mãi, JVM không tự gỡ.",
            en: "Two threads hold locks the other needs: stuck forever; the JVM won't break it.",
          },
          hook: {
            vi: "DB tự rollback một bên; JVM thì không.",
            en: "A database rolls one side back; the JVM doesn't.",
          },
          points: [
            {
              vi: "Khoá theo cùng một thứ tự toàn cục.",
              en: "Acquire locks in one global order.",
            },
            {
              vi: "Hoặc tryLock có timeout.",
              en: "Or use tryLock with a timeout.",
            },
            {
              vi: "Tìm bằng thread dump (jstack): báo deadlock.",
              en: "Find it with a thread dump (jstack): it reports deadlocks.",
            },
          ],
        },
        {
          id: "threadlocal",
          title: "ThreadLocal",
          key: {
            vi: "ThreadLocal: mỗi thread giữ một bản riêng của biến.",
            en: "ThreadLocal: each thread holds its own copy of a variable.",
          },
          points: [
            {
              vi: "Thread trong pool sống lâu: luôn remove() trong finally.",
              en: "Pooled threads live long: always remove() in finally.",
            },
            {
              vi: "Quên remove: rò bộ nhớ, lộ dữ liệu request trước.",
              en: "Forget it: memory leaks, the previous request's data leaks.",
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
            vi: "NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED; BLOCKED là chờ monitor.",
            en: "NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED; BLOCKED means waiting for a monitor.",
          },
          question: { topic: "concurrency", slug: "java-thread-lifecycle-states" },
        },
        {
          q: {
            vi: "Bắt InterruptedException rồi làm gì?",
            en: "What do you do after catching InterruptedException?",
          },
          a: {
            vi: "Bật lại cờ bằng interrupt() hoặc ném tiếp; đừng nuốt im lặng.",
            en: "Restore the flag with interrupt() or rethrow; never swallow it.",
          },
          question: { topic: "concurrency", slug: "interruptedexception-handling" },
        },
        {
          q: { vi: "Race condition là gì?", en: "What is a race condition?" },
          a: {
            vi: "Kết quả phụ thuộc thứ tự chạy của thread, như `count++` mất lượt.",
            en: "The result depends on thread timing, like `count++` losing updates.",
          },
          question: { topic: "concurrency", slug: "java-race-condition" },
        },
      ],
      recall: [
        { vi: "Thread chung heap, riêng stack.", en: "Threads share the heap, not stacks." },
        { vi: "start() tạo thread, run() thì không.", en: "start() spawns a thread; run() doesn't." },
        { vi: "BLOCKED: chờ vào synchronized.", en: "BLOCKED: waiting to enter synchronized." },
        { vi: "count++ không nguyên tử.", en: "count++ is not atomic." },
        { vi: "Bắt InterruptedException: bật lại cờ.", en: "Caught InterruptedException: restore the flag." },
        { vi: "ThreadLocal trong pool: luôn remove().", en: "ThreadLocal in a pool: always remove()." },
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
          title: { vi: "Ba vấn đề", en: "Three problems" },
          key: {
            vi: "Code đa luồng phải đúng ba thứ: nguyên tử, nhìn thấy, thứ tự.",
            en: "Concurrent code must get three things right: atomicity, visibility, ordering.",
          },
          hook: {
            vi: "volatile = nhìn thấy; synchronized = nhìn thấy + độc quyền.",
            en: "volatile = visibility; synchronized = visibility + exclusion.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Vấn đề", en: "Problem" }, { vi: "Lỗi", en: "Bug" }, "synchronized", "volatile"],
            rows: [
              [{ vi: "Nguyên tử", en: "Atomicity" }, { vi: "count++ mất lượt", en: "count++ loses updates" }, "✓", "✗"],
              [{ vi: "Nhìn thấy", en: "Visibility" }, { vi: "thread khác đọc giá trị cũ", en: "another thread reads a stale value" }, "✓", "✓"],
              [{ vi: "Thứ tự", en: "Ordering" }, { vi: "JIT, CPU đảo lệnh", en: "JIT or CPU reorders" }, "✓", "✓"],
            ],
          },
        },
        {
          id: "synchronized",
          title: "synchronized",
          key: {
            vi: "synchronized lấy monitor của một object: mỗi lúc chỉ một thread ở trong.",
            en: "synchronized takes an object's monitor: one thread inside at a time.",
          },
          points: [
            {
              vi: "Nên khoá object `private final`, đừng khoá chuỗi.",
              en: "Lock a `private final` object, never a string.",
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
          title: { vi: "Tái nhập", en: "Reentrancy" },
          key: {
            vi: "Thread đang giữ khoá được vào lại chính khoá đó: JVM đếm số lần.",
            en: "A thread holding a lock may enter it again: the JVM counts the holds.",
          },
          points: [
            {
              vi: "Thoát hết các lần vào thì mới nhả khoá.",
              en: "Released only when every hold has exited.",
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
          title: "Happens-before",
          key: {
            vi: "A happens-before B: B chắc chắn thấy mọi thứ A đã ghi.",
            en: "A happens-before B: B is guaranteed to see everything A wrote.",
          },
          points: [
            {
              vi: "Không có quan hệ này: không cam kết thấy gì.",
              en: "Without this relation: no visibility guarantee at all.",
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
          title: "volatile",
          key: {
            vi: "volatile cho nhìn thấy và thứ tự, không cho nguyên tử.",
            en: "volatile gives visibility and ordering, not atomicity.",
          },
          points: [
            {
              vi: "Hợp khi giá trị mới không phụ thuộc giá trị cũ.",
              en: "Fits when the new value doesn't depend on the old.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "volatile boolean running = true;",
                note: { vi: "cờ dừng: đúng", en: "stop flag: correct" },
              },
              {
                code: "volatile int count; count++;",
                note: { vi: "vẫn mất lượt", en: "still loses updates" },
              },
            ],
          },
        },
        {
          id: "atomic",
          title: { vi: "Atomic và CAS", en: "Atomics and CAS" },
          key: {
            vi: "AtomicInteger dùng CAS: so sánh rồi đổi, trượt thì thử lại, không khoá.",
            en: "AtomicInteger uses CAS: compare and swap, retry on failure, no lock.",
          },
          points: [
            {
              vi: "Tranh chấp cao chỉ để đếm: LongAdder nhanh hơn.",
              en: "High-contention counting only: LongAdder is faster.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "counter.incrementAndGet();",
                note: { vi: "++ nguyên tử", en: "atomic ++" },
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
          title: "synchronized vs ReentrantLock",
          key: {
            vi: "Mặc định synchronized; cần tryLock, timeout, fair hay nhiều Condition thì ReentrantLock.",
            en: "Default to synchronized; for tryLock, timeouts, fairness or several Conditions, ReentrantLock.",
          },
          points: [
            {
              vi: "Cả hai đều tái nhập, đều đảm bảo happens-before.",
              en: "Both are reentrant and both give happens-before.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "lock.lock();" },
              { code: "try { work(); }" },
              {
                code: "finally { lock.unlock(); }",
                note: { vi: "quên là giữ khoá mãi", en: "forget it: held forever" },
              },
            ],
          },
        },
        {
          id: "dcl",
          title: "Double-checked locking",
          key: {
            vi: "Singleton kiểm hai lần phải có volatile, kẻo thread khác thấy object dựng dở.",
            en: "A double-checked singleton needs volatile, or another thread may see a half-built object.",
          },
          points: [
            {
              vi: "Gọn hơn: holder class hoặc enum.",
              en: "Simpler: a holder class or an enum.",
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
            vi: "volatile chỉ cho nhìn thấy và thứ tự; synchronized thêm độc quyền, nên nguyên tử.",
            en: "volatile gives visibility and ordering; synchronized adds exclusion, hence atomicity.",
          },
          question: { topic: "concurrency", slug: "volatile-happens-before" },
        },
        {
          q: {
            vi: "synchronized hoạt động thế nào?",
            en: "How does synchronized work?",
          },
          a: {
            vi: "Lấy monitor của object, tái nhập được; nhả khoá happens-before lần khoá sau.",
            en: "It takes the object's monitor, reentrantly; unlock happens-before the next lock.",
          },
          question: { topic: "concurrency", slug: "synchronized-how-it-works" },
        },
        {
          q: {
            vi: "Khi nào dùng ReentrantLock thay synchronized?",
            en: "When use ReentrantLock over synchronized?",
          },
          a: {
            vi: "Khi cần tryLock, timeout, khoá công bằng hoặc nhiều Condition.",
            en: "When you need tryLock, timeouts, fairness or several Conditions.",
          },
          question: { topic: "concurrency", slug: "synchronized-vs-reentrantlock" },
        },
      ],
      recall: [
        { vi: "Ba thứ: nguyên tử, nhìn thấy, thứ tự.", en: "Three things: atomicity, visibility, ordering." },
        { vi: "synchronized method thường: khoá this.", en: "synchronized instance method: locks this." },
        { vi: "synchronized tái nhập được.", en: "synchronized is reentrant." },
        { vi: "volatile không làm count++ nguyên tử.", en: "volatile doesn't make count++ atomic." },
        { vi: "Đếm nhiều thread: AtomicInteger, LongAdder.", en: "Shared counters: AtomicInteger, LongAdder." },
        { vi: "unlock() luôn trong finally.", en: "unlock() always in finally." },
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
          title: { vi: "Vì sao cần pool", en: "Why a pool" },
          key: {
            vi: "Thread nền tạo tốn kém: pool tái dùng thread và giới hạn số lượng.",
            en: "Platform threads are costly to create: a pool reuses them and caps their number.",
          },
          points: [
            {
              vi: "Mỗi thread nền giữ một thread OS và stack riêng.",
              en: "Each platform thread holds an OS thread and its own stack.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              "submit(task)",
              { vi: "hàng đợi", en: "queue" },
              { vi: "worker rảnh lấy", en: "a free worker takes it" },
              { vi: "chạy", en: "run" },
            ],
          },
        },
        {
          id: "tpe-flow",
          title: {
            vi: "ThreadPoolExecutor nhận việc",
            en: "How ThreadPoolExecutor takes a task",
          },
          key: {
            vi: "Core trước, rồi hàng đợi, rồi thêm thread tới max, cuối cùng từ chối.",
            en: "Core threads first, then the queue, then extra threads up to max, then reject.",
          },
          hook: {
            vi: "Hàng đợi vô hạn thì không bao giờ vượt core.",
            en: "With an unbounded queue, it never grows past core.",
          },
          points: [],
          art: {
            kind: "flow",
            steps: [
              { vi: "< core: thread mới", en: "< core: new thread" },
              { vi: "vào hàng đợi", en: "enqueue" },
              { vi: "đầy: thêm tới max", en: "full: grow to max" },
              { vi: "vẫn đầy: từ chối", en: "still full: reject" },
            ],
          },
        },
        {
          id: "factories",
          title: { vi: "Bẫy của Executors.*", en: "Executors.* traps" },
          key: {
            vi: "Factory tiện nhưng giấu thứ vô hạn: production thì tự dựng ThreadPoolExecutor.",
            en: "The factories hide something unbounded: in production, build a ThreadPoolExecutor.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Vô hạn", en: "Unbounded" }, { vi: "Rủi ro", en: "Risk" }],
            rows: [
              ["newFixedThreadPool", { vi: "hàng đợi", en: "queue" }, { vi: "việc dồn, OOM", en: "backlog, OOM" }],
              ["newSingleThreadExecutor", { vi: "hàng đợi", en: "queue" }, { vi: "việc dồn, OOM", en: "backlog, OOM" }],
              ["newCachedThreadPool", { vi: "số thread", en: "thread count" }, { vi: "hàng nghìn thread", en: "thousands of threads" }],
            ],
          },
        },
        {
          id: "rejection",
          title: { vi: "Chính sách từ chối", en: "Rejection policies" },
          key: {
            vi: "Hết chỗ thì RejectedExecutionHandler quyết; mặc định AbortPolicy ném exception.",
            en: "When full, the RejectedExecutionHandler decides; the default AbortPolicy throws.",
          },
          points: [
            {
              vi: "Sau shutdown(), việc mới cũng bị từ chối.",
              en: "After shutdown(), new tasks are rejected too.",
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
              ["CallerRunsPolicy", { vi: "thread gửi tự chạy: hãm tốc", en: "the submitter runs it: backpressure" }],
              ["DiscardPolicy", { vi: "bỏ im lặng", en: "drops it silently" }],
              ["DiscardOldestPolicy", { vi: "bỏ việc cũ nhất trong hàng đợi, thử lại", en: "drops the oldest queued task, retries" }],
            ],
          },
        },
        {
          id: "sizing",
          title: { vi: "Chọn số thread", en: "Sizing the pool" },
          key: {
            vi: "CPU-bound ≈ số core; I/O-bound nhiều hơn, theo tỉ lệ chờ trên tính.",
            en: "CPU-bound ≈ core count; I/O-bound more, by the wait-to-compute ratio.",
          },
          points: [
            {
              vi: "Việc nào cũng gọi DB: vượt pool kết nối là thừa.",
              en: "If every task hits the DB, beyond the connection pool is waste.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "threads = cores * (1 + wait / compute)",
                note: { vi: "điểm xuất phát, rồi đo lại", en: "a starting point, then measure" },
              },
            ],
          },
        },
        {
          id: "exceptions",
          title: { vi: "Exception trong pool", en: "Exceptions in a pool" },
          key: {
            vi: "execute() để exception giết worker; submit() giấu nó trong Future tới khi get().",
            en: "execute() lets the exception kill the worker; submit() hides it in the Future until get().",
          },
          points: [
            {
              vi: "submit() mà không get(): lỗi biến mất không dấu vết.",
              en: "submit() without get(): the error vanishes without a trace.",
            },
            {
              vi: "execute(): pool thay worker, lỗi tới UncaughtExceptionHandler.",
              en: "execute(): the pool replaces the worker; the error hits the UncaughtExceptionHandler.",
            },
          ],
        },
        {
          id: "shutdown",
          title: { vi: "Tắt pool", en: "Shutting down" },
          key: {
            vi: "shutdown() ngừng nhận, chạy nốt; shutdownNow() interrupt và trả lại việc chưa chạy.",
            en: "shutdown() stops intake and drains; shutdownNow() interrupts and returns queued tasks.",
          },
          points: [
            {
              vi: "Java 19+: ExecutorService là AutoCloseable, close() chờ xong.",
              en: "Java 19+: ExecutorService is AutoCloseable; close() waits.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "pool.shutdown();" },
              {
                code: "if (!pool.awaitTermination(30, SECONDS)) pool.shutdownNow();",
                note: { vi: "chờ có hạn", en: "bounded wait" },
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
            vi: "Dưới core thì tạo thread, rồi xếp hàng, đầy thì thêm tới max, rồi từ chối.",
            en: "Below core it adds a thread, then queues, then grows to max, then rejects.",
          },
          question: { topic: "concurrency", slug: "executorservice-thread-pool-basics" },
        },
        {
          q: {
            vi: "Chọn kích thước thread pool thế nào?",
            en: "How do you size a thread pool?",
          },
          a: {
            vi: "CPU-bound theo số core; I/O-bound nhân theo tỉ lệ chờ, rồi đo.",
            en: "CPU-bound by core count; I/O-bound scaled by wait ratio, then measure.",
          },
          question: { topic: "concurrency", slug: "thread-pool-sizing" },
        },
        {
          q: {
            vi: "Exception trong việc gửi vào pool đi đâu?",
            en: "Where does an exception in a pooled task go?",
          },
          a: {
            vi: "execute(): tới UncaughtExceptionHandler; submit(): nằm trong Future tới khi get().",
            en: "execute(): to the UncaughtExceptionHandler; submit(): kept in the Future until get().",
          },
          question: { topic: "concurrency", slug: "exception-in-executor-and-async-thread" },
        },
      ],
      recall: [
        { vi: "Core, hàng đợi, max, rồi từ chối.", en: "Core, queue, max, then reject." },
        { vi: "Hàng đợi vô hạn: không vượt core.", en: "Unbounded queue: never past core." },
        { vi: "Mặc định AbortPolicy ném exception.", en: "Default AbortPolicy throws." },
        { vi: "CallerRunsPolicy: hãm tốc người gửi.", en: "CallerRunsPolicy: slows the submitter." },
        { vi: "submit() giấu exception trong Future.", en: "submit() hides exceptions in the Future." },
        { vi: "Tắt pool: shutdown rồi awaitTermination.", en: "Shut down: shutdown, then awaitTermination." },
      ],
    },
    {
      id: "completable-future",
      title: { vi: "CompletableFuture", en: "CompletableFuture" },
      topics: ["concurrency"],
      blocks: [
        {
          id: "future-vs-cf",
          title: "Future vs CompletableFuture",
          key: {
            vi: "Future chỉ có get() chặn; CompletableFuture nối bước, gộp, bắt lỗi không chặn.",
            en: "Future only has a blocking get(); CompletableFuture chains, combines and handles errors without blocking.",
          },
          points: [],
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
          title: { vi: "Pool mặc định", en: "The default pool" },
          key: {
            vi: "Không truyền executor thì các hàm *Async chạy trên ForkJoinPool.commonPool().",
            en: "Without an executor, the *Async methods run on ForkJoinPool.commonPool().",
          },
          points: [
            {
              vi: "commonPool mặc định số core − 1, dùng chung cả JVM.",
              en: "commonPool defaults to cores − 1 threads, shared JVM-wide.",
            },
            {
              vi: "Máy ≤ 2 core: mặc định mỗi việc một thread mới.",
              en: "On ≤ 2 cores, by default each task gets a new thread.",
            },
            {
              vi: "Việc chặn I/O: luôn truyền executor riêng.",
              en: "Blocking I/O: always pass your own executor.",
            },
          ],
        },
        {
          id: "compose",
          title: "thenApply, thenCompose, thenCombine",
          key: {
            vi: "thenApply đổi kết quả; thenCompose nối bước trả CF; thenCombine gộp hai CF.",
            en: "thenApply maps the result; thenCompose chains a CF-returning step; thenCombine merges two CFs.",
          },
          hook: {
            vi: "thenApply với hàm trả CF: ra CF lồng CF.",
            en: "thenApply with a CF-returning function: you get CF<CF<T>>.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Hàm", en: "Method" }, { vi: "Giống", en: "Like" }, { vi: "Dùng khi", en: "Use when" }],
            rows: [
              ["thenApply", "map", { vi: "biến đổi thường", en: "a plain transform" }],
              ["thenCompose", "flatMap", { vi: "bước sau cũng async", en: "the next step is async too" }],
              ["thenCombine", "zip", { vi: "cần hai kết quả độc lập", en: "two independent results" }],
            ],
          },
        },
        {
          id: "async-suffix",
          title: "thenApply vs thenApplyAsync",
          key: {
            vi: "thenApply chạy trên thread vừa hoàn tất bước trước, hoặc thread gọi nếu đã xong.",
            en: "thenApply runs on the thread that completed the prior stage, or the caller if already done.",
          },
          points: [
            {
              vi: "Bước nặng hoặc chặn: dùng bản Async kèm executor.",
              en: "Heavy or blocking step: use the Async form with an executor.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Chạy trên", en: "Runs on" }],
            rows: [
              ["thenApply(f)", { vi: "thread hoàn tất hoặc thread gọi", en: "completing thread or caller" }],
              ["thenApplyAsync(f)", { vi: "pool mặc định (commonPool)", en: "default pool (commonPool)" }],
              ["thenApplyAsync(f, ex)", "ex"],
            ],
          },
        },
        {
          id: "all-of",
          title: "allOf / anyOf",
          key: {
            vi: "allOf chờ tất cả và trả CompletableFuture<Void>: lấy từng kết quả bằng join().",
            en: "allOf waits for all and returns CompletableFuture<Void>: read each result with join().",
          },
          points: [
            {
              vi: "anyOf: cái đầu tiên xong, kể cả lỗi, là xong.",
              en: "anyOf: completes with the first to finish, errors included.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "CompletableFuture.allOf(price, stock).join();" },
              {
                code: "return new View(price.join(), stock.join());",
                note: { vi: "đã xong, không chặn", en: "already done, no wait" },
              },
            ],
          },
        },
        {
          id: "errors",
          title: { vi: "Xử lý lỗi", en: "Error handling" },
          key: {
            vi: "Lỗi bỏ qua các bước sau; bắt ở cuối chuỗi bằng exceptionally hoặc handle.",
            en: "An error skips the later steps; catch it at the end with exceptionally or handle.",
          },
          points: [
            {
              vi: "join() ném CompletionException; get() ném ExecutionException (checked).",
              en: "join() throws CompletionException; get() throws checked ExecutionException.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Hàm", en: "Method" }, { vi: "Nhận", en: "Gets" }, { vi: "Đổi kết quả?", en: "Changes result?" }],
            rows: [
              ["exceptionally", { vi: "lỗi", en: "the error" }, { vi: "có: giá trị dự phòng", en: "yes: a fallback" }],
              ["handle", { vi: "kết quả hoặc lỗi", en: "result or error" }, { vi: "có", en: "yes" }],
              ["whenComplete", { vi: "kết quả hoặc lỗi", en: "result or error" }, { vi: "không: để log", en: "no: for logging" }],
            ],
          },
        },
        {
          id: "timeout",
          title: "Timeout",
          key: {
            vi: "Luôn đặt timeout: orTimeout báo lỗi, completeOnTimeout trả giá trị dự phòng.",
            en: "Always set a timeout: orTimeout fails, completeOnTimeout supplies a fallback.",
          },
          points: [
            {
              vi: "Timeout không dừng việc đang chạy bên dưới.",
              en: "A timeout doesn't stop the work running underneath.",
            },
            {
              vi: "cancel(true) cũng không interrupt thread đang chạy.",
              en: "cancel(true) doesn't interrupt the running thread either.",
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
          title: { vi: "Mất ngữ cảnh", en: "Lost context" },
          key: {
            vi: "Thứ gắn ThreadLocal (MDC, SecurityContext, @Transactional) không theo sang thread của pool.",
            en: "ThreadLocal-bound state (MDC, SecurityContext, @Transactional) doesn't follow you into pool threads.",
          },
          points: [
            {
              vi: "Truyền qua tham số, hoặc bọc executor để chép ngữ cảnh.",
              en: "Pass values as arguments, or wrap the executor to copy context.",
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
            vi: "Nối bước, gộp nhiều việc, bắt lỗi và timeout mà không chặn thread.",
            en: "Chaining, combining, error handling and timeouts without blocking a thread.",
          },
          question: { topic: "concurrency", slug: "completablefuture-vs-future" },
        },
        {
          q: {
            vi: "Gọi song song ba service có timeout thế nào?",
            en: "How do you call three services in parallel with a timeout?",
          },
          a: {
            vi: "supplyAsync với executor riêng, orTimeout từng cái, allOf rồi join().",
            en: "supplyAsync on your own executor, orTimeout on each, allOf then join().",
          },
          question: { topic: "concurrency", slug: "completablefuture-parallel-calls-timeout" },
        },
        {
          q: {
            vi: "thenApply khác thenApplyAsync thế nào?",
            en: "How does thenApply differ from thenApplyAsync?",
          },
          a: {
            vi: "thenApply chạy trên thread hoàn tất; Async đẩy sang executor, mặc định commonPool.",
            en: "thenApply runs on the completing thread; Async hands off to an executor, commonPool by default.",
          },
        },
      ],
      recall: [
        { vi: "*Async không executor: commonPool.", en: "*Async without an executor: commonPool." },
        { vi: "I/O chặn: truyền executor riêng.", en: "Blocking I/O: pass your own executor." },
        { vi: "thenCompose như flatMap, thenCombine gộp hai.", en: "thenCompose is flatMap; thenCombine merges two." },
        { vi: "thenApply chạy trên thread hoàn tất.", en: "thenApply runs on the completing thread." },
        { vi: "allOf rồi join() từng cái.", en: "allOf, then join() each one." },
        { vi: "Timeout không dừng việc bên dưới.", en: "A timeout doesn't stop the work." },
      ],
    },
    {
      id: "virtual-threads",
      title: { vi: "Virtual thread", en: "Virtual threads" },
      topics: ["concurrency", "jvm"],
      blocks: [
        {
          id: "what",
          title: { vi: "Virtual thread là gì", en: "What a virtual thread is" },
          key: {
            vi: "Thread nhẹ do JVM lập lịch, chạy nhờ trên vài carrier thread (Java 21, JEP 444).",
            en: "A lightweight thread scheduled by the JVM onto a few carrier threads (Java 21, JEP 444).",
          },
          points: [],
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
          title: { vi: "Chặn I/O thì nhả carrier", en: "Blocking I/O frees the carrier" },
          key: {
            vi: "Gặp I/O chặn, virtual thread tháo khỏi carrier; carrier đi chạy thread khác.",
            en: "On blocking I/O the virtual thread unmounts; the carrier runs another one.",
          },
          hook: {
            vi: "Viết code chặn kiểu cũ, được thông lượng như async.",
            en: "Write plain blocking code, get async-like throughput.",
          },
          points: [
            {
              vi: "Carrier là một ForkJoinPool, mặc định cỡ số core.",
              en: "Carriers are a ForkJoinPool sized to the core count by default.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "chạy trên carrier", en: "run on a carrier" },
              { vi: "chặn I/O: unmount", en: "block on I/O: unmount" },
              { vi: "I/O xong", en: "I/O ready" },
              { vi: "mount lại, carrier bất kỳ", en: "remount on any carrier" },
            ],
          },
        },
        {
          id: "create",
          title: { vi: "Tạo virtual thread", en: "Creating virtual threads" },
          key: {
            vi: "Mỗi việc một virtual thread; không cần, cũng không nên pool chúng.",
            en: "One virtual thread per task; there is no need, and no point, to pool them.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "Thread.ofVirtual().start(task);" },
              { code: "Executors.newVirtualThreadPerTaskExecutor()" },
              { code: "spring.threads.virtual.enabled=true", note: "Spring Boot 3.2+" },
            ],
          },
        },
        {
          id: "when",
          title: { vi: "Khi nào dùng", en: "When to use them" },
          key: {
            vi: "Tăng thông lượng cho việc chờ I/O nhiều; không làm code tính toán nhanh hơn.",
            en: "They raise throughput for I/O-heavy work; they don't speed up CPU-bound code.",
          },
          hook: {
            vi: "Nhiều làn xe hơn, không phải xe chạy nhanh hơn.",
            en: "More lanes, not faster cars.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Việc", en: "Workload" },
              { vi: "Hợp?", en: "Fit?" },
            ],
            rows: [
              [{ vi: "web gọi DB, HTTP", en: "web calls to DB, HTTP" }, { vi: "rất hợp", en: "great" }],
              [{ vi: "tính toán nặng", en: "heavy compute" }, { vi: "không lợi: pool cỡ số core", en: "no gain: a core-sized pool" }],
            ],
          },
        },
        {
          id: "limit",
          title: { vi: "Giới hạn tài nguyên", en: "Limiting resources" },
          key: {
            vi: "Thread hết là giới hạn; DB, API ngoài thì vẫn có hạn: chặn bằng Semaphore.",
            en: "Threads stop being the limit; DBs and APIs still are: cap them with a Semaphore.",
          },
          points: [
            {
              vi: "Pool kết nối DB thành nút cổ chai mới.",
              en: "The DB connection pool becomes the new bottleneck.",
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
          title: "Pinning",
          key: {
            vi: "Pinned: virtual thread chặn mà không nhả carrier, carrier đứng chờ theo.",
            en: "Pinned: the virtual thread blocks without releasing its carrier, which idles with it.",
          },
          points: [
            {
              vi: "Bắt bằng JFR: sự kiện `jdk.VirtualThreadPinned`.",
              en: "Catch it with JFR: the `jdk.VirtualThreadPinned` event.",
            },
            {
              vi: "Kẹt ở JDK 21: thay synchronized quanh I/O bằng ReentrantLock.",
              en: "Stuck on JDK 21: swap synchronized around I/O for ReentrantLock.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Chặn khi đang trong", en: "Blocking while inside" }, "JDK 21–23", "JDK 24+ (JEP 491)"],
            rows: [
              ["synchronized, Object.wait()", "pin", { vi: "hết pin", en: "no pin" }],
              [{ vi: "native, hàm FFM", en: "native, FFM call" }, "pin", { vi: "vẫn pin", en: "still pins" }],
              [{ vi: "khởi tạo class", en: "class initializer" }, "pin", { vi: "vẫn pin", en: "still pins" }],
            ],
          },
        },
        {
          id: "scoped-value",
          title: "ThreadLocal vs ScopedValue",
          key: {
            vi: "Triệu thread là triệu bản ThreadLocal: ưu tiên ScopedValue (chính thức từ Java 25).",
            en: "A million threads mean a million ThreadLocal copies: prefer ScopedValue (final in Java 25).",
          },
          points: [
            {
              vi: "ThreadLocal vẫn chạy, chỉ tốn bộ nhớ.",
              en: "ThreadLocal still works; it just costs memory.",
            },
            {
              vi: "Đừng cache object đắt trong ThreadLocal: thread không tái dùng.",
              en: "Don't cache costly objects in ThreadLocal: threads aren't reused.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "static final ScopedValue<User> USER = ScopedValue.newInstance();" },
              {
                code: "ScopedValue.where(USER, user).run(() -> handle());",
                note: { vi: "chỉ đọc, hết phạm vi là hết", en: "read-only, gone after the scope" },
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
            vi: "Thread-per-request với hàng triệu việc chờ I/O, không cần code async.",
            en: "Thread-per-request at millions of I/O waits, without async code.",
          },
          question: { topic: "concurrency", slug: "java-virtual-threads" },
        },
        {
          q: {
            vi: "Pinning là gì, JDK 24 sửa được đến đâu?",
            en: "What is pinning, and how much did JDK 24 fix?",
          },
          a: {
            vi: "JEP 491 bỏ pin do synchronized; native và khởi tạo class vẫn pin.",
            en: "JEP 491 removed synchronized pinning; native calls and class init still pin.",
          },
          question: { topic: "concurrency", slug: "virtual-thread-pinning-jep-491" },
        },
        {
          q: {
            vi: "ScopedValue hơn ThreadLocal ở đâu?",
            en: "Why ScopedValue over ThreadLocal?",
          },
          a: {
            vi: "Bất biến, có phạm vi rõ, tự dọn; rẻ khi có hàng triệu thread.",
            en: "Immutable, clearly scoped, self-cleaning; cheap across millions of threads.",
          },
          question: { topic: "concurrency", slug: "scopedvalue-vs-threadlocal" },
        },
      ],
      recall: [
        { vi: "Virtual thread chính thức từ Java 21.", en: "Virtual threads: final since Java 21." },
        { vi: "Chặn I/O thì nhả carrier.", en: "Blocking I/O frees the carrier." },
        { vi: "Không pool virtual thread.", en: "Never pool virtual threads." },
        { vi: "Việc CPU: không nhanh hơn.", en: "CPU-bound work: no faster." },
        { vi: "JDK 24+: synchronized hết pin.", en: "JDK 24+: synchronized no longer pins." },
        { vi: "Giới hạn DB, API bằng Semaphore.", en: "Cap DBs and APIs with a Semaphore." },
      ],
    },
  ],
};
