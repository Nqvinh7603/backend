---
title: "Bộ nhớ ảo, page cache, swap và JVM trong container"
description: "Bộ nhớ ảo, bảng trang, TLB và page fault; overcommit, swap và OOM killer; vì sao RSS của JVM lớn hơn heap và cách tính memory limit cho container; page cache và mmap; cache của CPU, cache line, false sharing và lý do Java Memory Model tồn tại."
date: 2026-11-18
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [virtual-memory, page-cache, oom-killer, jvm-memory, false-sharing, cpu-cache]
---

> Cụm bài **Hệ điều hành cho backend**: [1. Kernel, process và thread](/posts/he-dieu-hanh-kernel-process-thread) · **2. Bộ nhớ ảo và page cache** · [3. I/O model và epoll](/posts/io-model-epoll-va-file-descriptor) · [4. File system và shell](/posts/linux-file-system-va-shell)

Ba tình huống hay gặp: pod Java bị `OOMKilled` dù heap mới dùng một nửa; `free -m` báo chỉ còn 200 MB "free" nhưng không ai lo; hai thread tăng hai biến khác nhau mà chậm gấp ba so với khi tách hai biến ra xa. Cả ba đến từ cách OS và CPU quản lý bộ nhớ.

Phần 2 đi từ bộ nhớ ảo, qua swap và OOM killer, tới JVM trong container, page cache, rồi cache của CPU. Nên đọc trước [phần 1](/posts/he-dieu-hanh-kernel-process-thread) (process, kernel mode).

## 1. Bộ nhớ ảo

Nếu chương trình dùng thẳng địa chỉ vật lý, process A ghi `x = 1` vào ô `0x2000`, process B ghi `x = 2` vào cùng ô đó, và A đọc lại thấy giá trị của B. Giải pháp là **bộ nhớ ảo**: mỗi process thấy một **không gian địa chỉ ảo** riêng, như thể nó có cả bộ nhớ cho mình. Địa chỉ mà code dùng là địa chỉ ảo; **MMU** (memory management unit, nằm trong CPU) dịch nó sang địa chỉ vật lý ở mỗi lần truy cập, dựa trên **bảng trang** (page table) mà kernel lập cho từng process.

Bộ nhớ được chia thành **trang** (page), thường 4 KB. Bảng trang ánh xạ trang ảo sang khung trang (frame) vật lý. Cùng địa chỉ ảo `0x2000` của A và B trỏ tới hai frame khác nhau:

```mermaid
flowchart LR
  A[Process A: địa chỉ ảo 0x2000] --> PTA[Bảng trang của A]
  B[Process B: địa chỉ ảo 0x2000] --> PTB[Bảng trang của B]
  PTA --> F7[Frame vật lý số 7]
  PTB --> F3[Frame vật lý số 3]
```

Mỗi mục trong bảng trang có thêm các bit thuộc tính: trang có đang nằm trong RAM không (present), được ghi không, user mode có được truy cập không, có được thực thi không (NX). Nhờ đó kernel chặn được ghi vào vùng code, chạy code từ vùng dữ liệu, và user mode đọc vùng kernel.

Trên x86-64, bảng trang có 4 cấp (5 cấp trên CPU mới), nên mỗi lần dịch địa chỉ có thể tốn tới 4 lần đọc bộ nhớ. Để không phải tra mỗi lần, CPU có **TLB** (translation lookaside buffer), một cache nhỏ (vài chục đến vài nghìn mục) lưu các bản dịch gần đây. Với trang 4 KB, 64 mục TLB chỉ phủ 256 KB; heap 8 GB truy cập ngẫu nhiên sẽ trượt TLB liên tục. **Huge page** (2 MB hoặc 1 GB) giảm số mục cần thiết đi 512 lần.

:::tradeoff[Transparent huge pages: bật cho JVM, tắt cho Redis và nhiều database]{level=senior}
Linux có **THP** (transparent huge pages): kernel tự gom các trang 4 KB liền nhau thành trang 2 MB. Với heap lớn của JVM, huge page giảm TLB miss, có thể nhanh hơn vài phần trăm đến hơn chục phần trăm cho workload nặng bộ nhớ; bật cho riêng JVM bằng `-XX:+UseTransparentHugePages` (khi THP ở chế độ `madvise`). Ngược lại, Redis, MongoDB và nhiều database khuyên **tắt** THP: việc gom trang ở nền gây khựng khó lường, và với copy-on-write sau `fork()` mỗi lần ghi phải sao chép 2 MB thay vì 4 KB. Mặc định an toàn trên server dùng chung là `madvise`: chỉ process nào xin mới được huge page.
:::

### Page fault

Bộ nhớ ảo được cấp **lười**: `malloc` hay `mmap` 1 GB chỉ giữ chỗ trong không gian địa chỉ. Lần đầu chạm vào một trang chưa có frame, MMU báo **page fault**, kernel cấp một frame rồi cho chạy tiếp.

- **Minor fault**: không cần đọc đĩa (cấp frame mới, hoặc trang đã nằm trong page cache). Tốn cỡ micro giây.
- **Major fault**: phải đọc từ đĩa (trang đã bị swap ra, hoặc đọc file qua mmap lần đầu). Tốn từ hàng chục µs (NVMe) tới hàng ms (HDD).

Đo bằng `ps -o min_flt,maj_flt -p <pid>` hoặc `pidstat -r`. Major fault liên tục trên một service là dấu hiệu thiếu RAM.

:::til[`-XX:+AlwaysPreTouch` trả trước chi phí page fault của heap]{level=senior}
Heap chỉ thành RAM thật khi được chạm lần đầu, nên vài phút đầu sau khởi động có latency cao hơn do page fault. `-XX:+AlwaysPreTouch` bắt JVM chạm vào toàn bộ heap lúc khởi động: khởi động chậm hơn (vài giây cho heap vài chục GB), nhưng RSS bằng heap ngay từ đầu, không còn page fault trong lúc phục vụ, và nếu container không đủ RAM thì nó chết ngay khi khởi động chứ không chết giữa giờ cao điểm.
:::

## 2. Khi cần nhiều hơn RAM: overcommit, swap và OOM killer

Slide viết "bộ nhớ ảo = bộ nhớ vật lý + swap". Câu này dễ gây hiểu nhầm.

:::pitfall[Bộ nhớ ảo không phải là "RAM cộng swap"]{level=mid}
Không gian địa chỉ ảo là một khái niệm độc lập: trên x86-64 mỗi process có tới 128 TB địa chỉ ảo, lớn hơn RAM cộng swap rất nhiều. Một JVM `-Xmx1g` thường có VSZ (virtual size) vài GB vì giữ chỗ cho heap, metaspace, code cache, stack của từng thread, nhưng RSS (bộ nhớ thật đang dùng) chỉ vài trăm MB. Thứ thật sự bị giới hạn bởi RAM cộng swap là bộ nhớ **đã được chạm vào và chưa thể bỏ đi**. Trang ảo có thể được nạp từ nhiều nơi: RAM, swap, hoặc chính file trên đĩa (code của chương trình, file được mmap). Vì vậy đừng báo động khi thấy VSZ lớn; theo dõi RSS, và trong container là working set.
:::

Linux cho phép **overcommit**: tổng bộ nhớ các process xin có thể vượt RAM cộng swap, vì phần lớn bộ nhớ xin về chưa bao giờ được chạm tới (`vm.overcommit_memory`: 0 là đoán theo heuristic, mặc định; 1 là luôn đồng ý; 2 là nghiêm ngặt). Khi RAM thật sự cạn, kernel **thu hồi** theo thứ tự đại khái:

1. Bỏ các trang của **page cache** chưa bị sửa (đọc lại từ đĩa được) và ghi các trang đã sửa (dirty) về đĩa.
2. Đẩy các trang **anonymous** (heap, stack, không có file đứng sau) ra **swap** nếu có. `vm.swappiness` (mặc định 60) điều chỉnh mức ưu tiên giữa hai việc này.
3. Nếu vẫn không đủ, **OOM killer** chọn một process (điểm `oom_score` cao nhất, gần như là process dùng nhiều RAM nhất) và kill bằng SIGKILL.

:::pitfall[Swap và garbage collector là cặp đôi tệ nhất]{level=senior}
Swap hợp với dữ liệu ít dùng: trang của một daemon ngủ cả ngày. Heap của JVM thì ngược lại: mỗi lần GC (đặc biệt là full GC hoặc pha marking) phải duyệt qua phần lớn heap. Nếu một phần heap đã bị đẩy ra swap, GC gây ra hàng nghìn major fault, pause 50 ms thành vài giây, và service trông như treo dù không chết. Vì vậy server chạy JVM thường tắt swap hoặc đặt `vm.swappiness` rất thấp, và Kubernetes mặc định chạy node không swap. Muốn "có chỗ dư", hãy dư ở RAM và giới hạn heap cho đúng, đừng trông vào swap.
:::

Trong container, giới hạn bộ nhớ là `memory.max` của cgroup (`resources.limits.memory` của Kubernetes). Vượt giới hạn thì OOM killer chạy **trong cgroup đó**, kill process, pod có trạng thái `OOMKilled` và exit code 137.

| | `java.lang.OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
|---|---|---|
| Ai phát hiện | JVM: heap đầy sau GC | Kernel: RSS của cgroup vượt `memory.max` |
| Có stack trace, heap dump không | có (`-XX:+HeapDumpOnOutOfMemoryError`) | không: SIGKILL, JVM không kịp làm gì |
| Nguyên nhân thường gặp | leak trên heap, `-Xmx` nhỏ | heap cộng bộ nhớ ngoài heap vượt limit |
| Cách xử lý | phân tích heap dump | giảm heap so với limit, đo bằng NMT |

## 3. JVM trong container: heap chỉ là một phần

RSS của một JVM gồm nhiều phần, heap chỉ là một:

- **Heap** (`-Xmx`).
- **Metaspace**: metadata của class. Spring Boot lớn có thể dùng 100–200 MB.
- **Code cache**: code đã được JIT biên dịch, tối đa 240 MB mặc định.
- **Thread stack**: mỗi thread giữ chỗ 1 MB ảo, thường dùng thật vài trăm KB.
- **Direct buffer** (`ByteBuffer.allocateDirect`, Netty, client Kafka) và vùng mmap.
- **Cấu trúc của GC** (remembered set, card table của G1: vài phần trăm của heap) và bộ nhớ của `malloc` (glibc arena, thư viện native).

Mặc định JVM nhận biết container lấy **25%** memory limit làm heap tối đa (`MaxRAMPercentage=25`). Kiểm chứng trong container `-m 512m` (JDK 21):

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 134217728       # 128 MB = 25% của 512 MB
$ java -XX:MaxRAMPercentage=75 -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 402653184       # 384 MB
```

Để thấy phần ngoài heap, bật **Native Memory Tracking**. Chương trình thử dưới đây có heap tối đa 128 MB, cấp 64 MB direct buffer và 200 thread đang ngủ. Kết quả trong container `-m 512m`:

```text
$ java -Xmx128m -XX:NativeMemoryTracking=summary NativeMem &
maxHeap=123 MB, heapCommitted=7 MB
VmRSS:   155644 kB
Threads: 213
$ jcmd <pid> VM.native_memory summary scale=MB
Total: reserved=1967MB, committed=118MB
-  Java Heap (reserved=128MB, committed=8MB)
-      Class (reserved=1024MB, committed=0MB)
-     Thread (reserved=425MB, committed=22MB)
-       Code (reserved=242MB, committed=7MB)
-      Other (reserved=64MB, committed=64MB)
- Metaspace (reserved=64MB, committed=1MB)
```

Heap mới commit 8 MB nhưng RSS đã 152 MB. "Other" 64 MB là direct buffer; 213 thread **giữ chỗ** 425 MB nhưng chỉ **commit** 22 MB. Reserved gần 2 GB không liên quan tới memory limit; thứ đáng xem là committed và RSS.

:::tradeoff[Đặt heap bao nhiêu phần trăm memory limit]{level=senior}
- **Mặc định 25%** an toàn nhưng phí: pod 2 GB chỉ có heap 512 MB, phần lớn RAM nằm không.
- **`MaxRAMPercentage=75`** là lựa chọn phổ biến cho service web thông thường: 25% còn lại đủ cho metaspace, code cache, vài trăm thread và GC. Không đủ khi app dùng nhiều direct memory (Netty, gRPC, client Kafka batch lớn) hoặc rất nhiều thread.
- **`-Xmx` cố định** (ví dụ `-Xmx1g` với limit 1,5 GB) rõ ràng hơn khi đã đo, nhưng phải sửa cả hai chỗ mỗi lần đổi limit.
Cách làm đúng là đo: chạy tải thật, xem RSS hoặc working set và NMT, rồi đặt limit bằng phần đo được cộng 20–30% dư. Thêm `-XX:+ExitOnOutOfMemoryError` để JVM tự chết và được khởi động lại thay vì chạy dở dang sau OOM, và giới hạn direct memory bằng `-XX:MaxDirectMemorySize` nếu app dùng nhiều.
:::

## 4. Page cache và mmap

Khi đọc file, kernel không đưa thẳng dữ liệu từ đĩa cho ứng dụng: nó đọc vào **page cache** (các trang RAM chứa nội dung file), rồi sao chép sang buffer của ứng dụng. Lần đọc sau, nếu trang còn trong cache, không cần chạm đĩa. Khi ghi, `write()` chỉ sửa trang trong page cache và đánh dấu dirty; kernel ghi xuống đĩa sau (vài giây), trừ khi ứng dụng gọi `fsync()`.

Vì vậy RAM "trống" trên Linux gần như luôn bị page cache dùng, và đó là điều tốt:

```text
$ free -m
               total   used   free  shared  buff/cache  available
Mem:           15890   6120    212     150        9558       9310
```

Cột cần nhìn là **available** (ước lượng bộ nhớ có thể cấp được, gồm cả page cache bỏ được), không phải **free**. Máy trên còn khoảng 9 GB dùng được.

Các hệ thống lưu trữ dựa hẳn vào page cache. **PostgreSQL** đặt `shared_buffers` khoảng 25% RAM và để phần còn lại cho page cache của OS (`effective_cache_size` báo cho planner biết điều đó). **Kafka** ghi log tuần tự vào page cache và để consumer đọc lại từ đó, gần như không chạm đĩa khi consumer theo kịp (xem [Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben)). Hệ quả: đừng cho JVM của broker Kafka heap quá lớn; RAM để cho page cache có giá trị hơn.

:::pitfall[Page cache được tính vào bộ nhớ của container]{level=senior}
Trong cgroup, trang page cache do process trong container đọc hoặc ghi được tính vào bộ nhớ của container. Một service ghi log hoặc file lớn có `container_memory_usage_bytes` tăng dần sát limit dù heap ổn định, và người ta tưởng có leak. Kernel sẽ thu hồi page cache sạch trước khi OOM kill, nên con số đúng để cảnh báo là **working set** (`container_memory_working_set_bytes` = usage trừ inactive file), cũng là con số kubelet dùng khi quyết định evict pod. Ngoại lệ đáng sợ hơn: dirty page chưa ghi kịp và `tmpfs` (`emptyDir` với `medium: Memory`) không bỏ được, chúng có thể đẩy container tới OOMKilled.
:::

**mmap** ánh xạ thẳng một file vào không gian địa chỉ của process: đọc mảng byte trong bộ nhớ chính là đọc page cache của file, không cần syscall `read` và không cần sao chép. Java có `FileChannel.map()` trả `MappedByteBuffer`. Kafka mmap file index; Lucene (Elasticsearch, OpenSearch) mmap các segment, nên Elasticsearch yêu cầu `vm.max_map_count` ít nhất 262144. Đổi lại, lỗi I/O trên vùng mmap hiện ra dưới dạng `SIGBUS` thay vì `IOException`, và trang bị đẩy khỏi cache gây major fault ngay trong thread đang xử lý request.

## 5. Cache của CPU và memory model

Slide về "memory model" nói về tầng cache giữa CPU và RAM:

| Tầng | Kích thước thường gặp | Độ trễ xấp xỉ |
|---|---|---|
| Thanh ghi | vài chục giá trị | dưới 1 ns |
| L1 (riêng mỗi core) | 32–128 KB | ~1 ns |
| L2 (riêng mỗi core hoặc cụm core) | 256 KB – vài MB | ~3–5 ns |
| L3 (chung) | vài MB – vài chục MB | ~10–20 ns |
| RAM | GB | ~80–100 ns |
| Đọc 4 KB ngẫu nhiên từ SSD NVMe | | ~20–100 µs |

Từ L1 tới RAM chậm đi khoảng 100 lần. CPU không đọc từng byte mà đọc theo **cache line**: 64 byte trên x86 và đa số ARM server (các chip Apple M báo 128 byte). Vì vậy duyệt mảng tuần tự rất nhanh (một lần nạp được 8 phần tử `long`, và bộ prefetch đoán được bước tiếp theo), còn duyệt `LinkedList` hay cây object rải rác thì mỗi bước là một cache miss.

Khi nhiều core giữ bản sao của cùng một cache line, chúng có thể thấy giá trị khác nhau (đúng như slide nói). Phần cứng giữ nhất quán bằng giao thức **cache coherence** (MESI và các biến thể): trước khi một core ghi vào line, các bản sao ở core khác bị đánh dấu không hợp lệ. Nhưng để chạy nhanh, mỗi core còn có **store buffer** và CPU, JIT đều được phép đổi thứ tự lệnh, nên một thread có thể chưa thấy giá trị thread khác vừa ghi. **Java Memory Model** tồn tại để quy định khi nào việc ghi của thread này chắc chắn được thread khác thấy: `volatile`, `synchronized`, `final` và các lớp trong `java.util.concurrent` chèn memory barrier đúng chỗ để tạo quan hệ happens-before (xem [race condition, volatile và deadlock](/posts/race-condition-volatile-deadlock)).

### False sharing

Coherence hoạt động theo cache line, không theo biến. Hai thread ghi hai biến khác nhau nhưng nằm chung một line sẽ liên tục làm mất hiệu lực line của nhau, như thể đang tranh chấp một biến chung. Đó là **false sharing**. Cách chữa: tách hai biến ra các line khác nhau bằng padding, hoặc dùng `@Contended`.

:::til[`LongAdder` chống false sharing bằng `@Contended`]{level=senior}
`LongAdder` chia bộ đếm thành nhiều ô (`Cell`), mỗi thread cộng vào một ô khác nhau, khi đọc thì cộng tất cả lại. Để các ô không nằm chung cache line, lớp `Cell` trong JDK được đánh dấu `@jdk.internal.vm.annotation.Contended`, khiến JVM chèn padding (mặc định 128 byte) quanh nó. Code ứng dụng cũng dùng được annotation này, nhưng phải mở bằng `--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` và `-XX:-RestrictContended`. Trong thực tế, dùng `LongAdder` cho bộ đếm metric bị nhiều thread ghi thay vì `AtomicLong` thường là đủ.
:::

## Bài tập

### Bài 1: Tính memory limit cho một service Spring Boot

**Đề.** Một service Spring Boot (Tomcat, Hibernate, client Kafka) chạy tải thật cho thấy: dữ liệu sống trên heap sau full GC khoảng 400 MB; metaspace 160 MB; khoảng 250 thread; client Kafka và Netty của WebClient dùng tổng cộng khoảng 100 MB direct memory. Đặt `-Xmx` và memory limit của container, giải thích.

**Lời giải.**

| Phần | Ước lượng | Lý do |
|---|---|---|
| Heap | 1.024 MB | khoảng 2,5 lần dữ liệu sống để GC không chạy liên tục |
| Metaspace | 160 MB | đo được |
| Code cache | 80 MB | thường 50–100 MB sau khi nóng |
| Thread stack | 125 MB | 250 thread × khoảng 0,5 MB commit |
| Direct buffer | 100 MB | đo được, chặn trên bằng `-XX:MaxDirectMemorySize=128m` |
| Cấu trúc GC (G1) | 60 MB | vài phần trăm của heap |
| malloc, thư viện native, khác | 100 MB | dư cho glibc arena, zip, SSL |
| **Tổng** | **khoảng 1,65 GB** | |

Cộng khoảng 20% dư: limit **2 GiB**, `-Xmx1g` (hoặc `MaxRAMPercentage=50`), request bằng limit. Kiểm chứng bằng load test, so NMT với working set của pod. Nếu working set tăng mãi trong khi heap ổn định, nghi leak ngoài heap (direct buffer, số thread tăng dần, glibc arena; thử `MALLOC_ARENA_MAX=2`).

### Bài 2: Đo false sharing

**Đề.** Viết chương trình cho hai thread, mỗi thread tăng biến `volatile long` của riêng mình 200 triệu lần. So sánh khi hai biến nằm sát nhau và khi được chèn padding 56 byte ở giữa.

```java
public class FalseSharing {
    static final long ITER = 200_000_000L;

    static final class Packed {          // a và b nằm sát nhau: cùng cache line
        volatile long a;
        volatile long b;
    }

    static final class Padded {          // 7 long (56 byte) đẩy b sang line khác
        volatile long a;
        long p1, p2, p3, p4, p5, p6, p7;
        volatile long b;
    }

    public static void main(String[] args) throws Exception {
        for (int round = 0; round < 5; round++) {
            Packed packed = new Packed();
            long t1 = run(() -> { for (long i = 0; i < ITER; i++) packed.a++; },
                          () -> { for (long i = 0; i < ITER; i++) packed.b++; });
            Padded padded = new Padded();
            long t2 = run(() -> { for (long i = 0; i < ITER; i++) padded.a++; },
                          () -> { for (long i = 0; i < ITER; i++) padded.b++; });
            System.out.printf("round %d: same line %5d ms | padded %5d ms%n", round, t1, t2);
        }
    }

    static long run(Runnable r1, Runnable r2) throws InterruptedException {
        Thread a = new Thread(r1), b = new Thread(r2);
        long t0 = System.nanoTime();
        a.start(); b.start(); a.join(); b.join();
        return (System.nanoTime() - t0) / 1_000_000;
    }
}
```

**Kết quả** (JDK 21):

```text
# macOS, Apple M4, 10 core
round 0: same line  1232 ms | padded   367 ms
round 4: same line  1048 ms | padded   366 ms

# Linux container trên máy ảo 2 vCPU
round 0: same line   928 ms | padded  1056 ms
round 2: same line   753 ms | padded   696 ms
round 4: same line   716 ms | padded   728 ms
```

**Giải thích.** Trên máy thật, padding nhanh gấp khoảng 3 lần: hai core không còn giành nhau một cache line. Trong máy ảo 2 vCPU thì gần như không khác biệt; nhiều khả năng hai vCPU không được giữ trên hai core vật lý riêng, hoặc hypervisor xếp chúng xen kẽ trên cùng một core, nên không có hai core thật cùng ghi. Lưu ý: JVM được phép sắp xếp lại field, nên padding bằng field không được đảm bảo (`@Contended` mới là cách chính thức); Apple M4 báo cache line 128 byte nên pad 128 byte mới chắc chắn; và đây là benchmark tay, không có JMH, chỉ tin vào bậc độ lớn. Bài học: false sharing chỉ đáng lo ở các biến bị nhiều thread **ghi** rất dày (bộ đếm, chỉ số hàng đợi); với code nghiệp vụ thông thường thì không.

## Câu hỏi phỏng vấn

### Junior

:::interview[Bộ nhớ ảo là gì và giải quyết vấn đề gì?]{level=junior}
Mỗi process thấy một không gian địa chỉ ảo riêng; MMU trong CPU dịch địa chỉ ảo sang địa chỉ vật lý qua bảng trang do kernel quản lý. Nó giải quyết việc các process ghi đè bộ nhớ của nhau, cho phép đặt quyền đọc, ghi, thực thi theo từng trang, và cho phép cấp bộ nhớ lười, chia sẻ trang (thư viện, copy-on-write), ánh xạ file vào bộ nhớ.
:::

:::interview[`free` trên Linux báo còn rất ít bộ nhớ free. Có đáng lo không?]{level=junior}
Thường là không: Linux dùng RAM trống làm page cache và bỏ nó khi process cần. Nhìn cột `available`, không phải `free`. Chỉ đáng lo khi `available` thấp, swap in/out liên tục (`si`, `so` trong `vmstat`) hoặc major fault tăng.
:::

:::interview[Page fault là gì? Minor và major khác nhau thế nào?]{level=junior}
Page fault xảy ra khi process truy cập một trang ảo chưa có frame vật lý hoặc không được phép truy cập. Minor fault được giải quyết không cần đĩa (cấp trang mới, hoặc trang đã có trong page cache), tốn micro giây. Major fault phải đọc đĩa (trang bị swap, file mmap chưa nạp), tốn từ chục µs tới ms. Major fault liên tục là dấu hiệu thiếu RAM.
:::

### Mid

:::interview[Vì sao RSS của JVM lớn hơn `-Xmx`?]{level=mid}
Heap chỉ là một phần. JVM còn metaspace, code cache, stack của mỗi thread, direct buffer và vùng mmap, cấu trúc của GC, và bộ nhớ `malloc` của thư viện native. Một service Spring Boot thường có 300–600 MB ngoài heap. Đo bằng `-XX:NativeMemoryTracking=summary` và `jcmd <pid> VM.native_memory summary`.
:::

:::interview[`OutOfMemoryError` và pod bị `OOMKilled` khác nhau thế nào?]{level=mid}
`OutOfMemoryError: Java heap space` là JVM báo heap đầy sau GC; có stack trace và có thể có heap dump. `OOMKilled` (exit 137) là kernel kill process vì RSS của cgroup vượt memory limit; JVM bị SIGKILL nên không có log hay dump. Cách sửa thứ nhất là tìm leak trên heap; thứ hai là giảm heap so với limit hoặc tìm phần ngoài heap đang lớn.
:::

:::interview[Vì sao không nên để JVM dùng swap?]{level=mid}
GC phải duyệt phần lớn heap; nếu một phần heap nằm trong swap, mỗi chu kỳ GC gây hàng loạt major fault, pause từ vài chục ms thành vài giây. Nên tắt swap hoặc đặt `vm.swappiness` rất thấp, và giới hạn heap để cả process vừa RAM.
:::

:::interview[Vì sao PostgreSQL và Kafka không dùng hết RAM cho cache của chính mình?]{level=mid}
Vì chúng dựa vào page cache của OS. PostgreSQL đặt `shared_buffers` khoảng 25% RAM và để phần còn lại cho page cache; Kafka ghi và đọc log qua page cache, và gửi dữ liệu cho consumer bằng zero-copy từ page cache. Page cache sống sót qua khi process khởi động lại, không gây áp lực GC, và kernel tự quản lý việc thu hồi.
:::

### Senior

:::interview[Bạn tính memory limit cho một service Java chạy trên Kubernetes thế nào?]{level=senior}
Đo chứ không đoán. Chạy tải thật, lấy dữ liệu sống sau full GC để chọn heap (khoảng 2–3 lần), đo phần ngoài heap bằng NMT (metaspace, code cache, thread, direct buffer, GC), cộng lại và thêm 20–30% dư. Đặt `-Xmx` hoặc `MaxRAMPercentage` tương ứng, giới hạn `MaxDirectMemorySize`, bật `ExitOnOutOfMemoryError`, request bằng limit. Theo dõi working set, không phải usage (usage gồm cả page cache).
:::

:::interview[False sharing là gì, khi nào đáng quan tâm?]{level=senior}
Cache coherence hoạt động theo cache line (64 byte, hoặc 128 trên một số chip ARM). Hai thread ghi hai biến khác nhau trên cùng một line làm mất hiệu lực line của nhau liên tục, chậm như tranh chấp thật; thí nghiệm trên Apple M4 chậm gấp khoảng 3 lần. Chỉ đáng quan tâm cho biến bị nhiều thread ghi rất dày (bộ đếm, con trỏ của ring buffer). Cách chữa: padding, `@Contended`, hoặc dùng sẵn `LongAdder`.
:::

:::interview[Cache coherence của CPU đã giữ nhất quán, sao Java vẫn cần `volatile`?]{level=senior}
Coherence chỉ đảm bảo các core đồng ý về giá trị của một cache line khi giá trị đó đã tới cache. Trước đó, giá trị có thể nằm trong store buffer của core, trong thanh ghi, hoặc bị JIT và CPU đổi thứ tự. `volatile` và các cơ chế đồng bộ chèn memory barrier và cấm JIT tối ưu bỏ lần đọc, tạo quan hệ happens-before mà Java Memory Model định nghĩa, nên đúng trên mọi kiến trúc CPU, kể cả ARM với memory model yếu hơn x86.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| virtual memory | /ˈvɜːtʃuəl ˈmeməri/ | bộ nhớ ảo | "Virtual memory gives every process its own address space." |
| page table | /peɪdʒ ˈteɪbl/ | bảng ánh xạ trang ảo sang frame | "The MMU walks the page table on a TLB miss." |
| TLB | /ˌtiː el ˈbiː/ | cache bản dịch địa chỉ | "Huge pages cut TLB misses on a large heap." |
| page fault | /peɪdʒ fɔːlt/ | truy cập trang chưa có frame | "Major page faults during GC are a sign the heap was swapped out." |
| resident set size | /ˈrezɪdənt set saɪz/ | bộ nhớ thật process đang dùng | "RSS is what the container limit cares about, not virtual size." |
| OOM killer | /ˌəʊ əʊ ˈem ˈkɪlə/ | cơ chế kernel kill process khi hết RAM | "Exit code 137 means the OOM killer or a SIGKILL." |
| page cache | /peɪdʒ kæʃ/ | RAM chứa nội dung file | "Kafka consumers that keep up read straight from the page cache." |
| working set | /ˈwɜːkɪŋ set/ | bộ nhớ đang thật sự cần | "I alert on working set, not on usage, because usage includes page cache." |
| cache line | /kæʃ laɪn/ | đơn vị 64 byte CPU nạp vào cache | "Coherence works per cache line, not per variable." |
| false sharing | /fɔːls ˈʃeərɪŋ/ | hai biến khác nhau chung một cache line | "Padding fixed a false sharing problem in our counters." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
