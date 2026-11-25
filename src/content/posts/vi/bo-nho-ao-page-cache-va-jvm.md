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

> Cụm bài **Hệ điều hành cho backend**: [1. Kernel, process và thread](/posts/he-dieu-hanh-kernel-process-thread) · **2. Bộ nhớ ảo và page cache** · [3. I/O model và epoll](/posts/io-model-epoll-va-file-descriptor)

Pod Java bị `OOMKilled` dù heap mới dùng một nửa; `free -m` báo còn 200 MB "free" mà không ai lo; hai thread tăng hai biến khác nhau lại chậm gấp ba. Bài này giải thích cả ba và cách tính memory limit cho service Java. Nên đọc trước [phần 1](/posts/he-dieu-hanh-kernel-process-thread) (process, kernel mode).

:::summary
- MMU dịch địa chỉ ảo qua bảng trang; TLB cache các bản dịch.
- Cấp lười: chạm lần đầu mới có RAM thật. Lo RSS, đừng lo VSZ.
- Hết RAM: bỏ page cache, ra swap, rồi OOM killer (container: exit 137).
- RSS của JVM = heap + ngoài heap; mặc định heap = 25% limit, đo bằng NMT.
- RAM "free" thấp là bình thường: nhìn `available`, container thì working set.
- Bẫy số 1: JVM với swap. GC chạm heap bị swap, pause 50 ms thành vài giây.
- Coherence chạy theo cache line 64 byte: hai biến nóng chung line gây false sharing.

**Hình dung:** khách nào cũng có "phòng 201" trên giấy; lễ tân (MMU) tra sổ (bảng trang) ra phòng thật, chỉ dọn khi khách bước vào.
:::

::::sheet
### Bộ nhớ ảo là gì
Mỗi process có **không gian địa chỉ ảo** riêng. **MMU** trong CPU dịch sang địa chỉ vật lý qua bảng trang (trang thường 4 KB); **TLB** cache các bản dịch gần đây.

```mermaid
flowchart TD
  A["Process A: 0x2000"] --> PA["Bảng trang của A"]
  B["Process B: 0x2000"] --> PB["Bảng trang của B"]
  PA --> F7["Frame vật lý số 7"]
  PB --> F3["Frame vật lý số 3"]
```

### Cấp lười và page fault
`malloc` 1 GB chỉ giữ chỗ; chạm lần đầu mới gây **page fault** và có RAM thật. VSZ lớn không đáng lo, **RSS** mới đáng lo.

| Loại | Khi nào | Giá |
| --- | --- | --- |
| Minor fault | Không cần đĩa | Micro giây |
| Major fault | Đọc đĩa: swap, mmap lần đầu | Chục µs tới ms |

### Khi RAM cạn
Linux cho xin nhiều hơn RAM có (**overcommit**). Khi RAM thật cạn, kernel thu hồi theo thứ tự rồi mới giết process.

- Bỏ page cache sạch, ghi dirty page về đĩa
- Đẩy trang anonymous (heap, stack) ra swap
- **OOM killer** gửi SIGKILL cho process `oom_score` cao nhất
- Container: `OOMKilled`, exit 137, không có heap dump

### JVM trong container
RSS của JVM = heap + metaspace + code cache + thread stack + direct buffer + GC + malloc. Mặc định heap chỉ **25%** memory limit.

| | `OutOfMemoryError` | `OOMKilled` |
| --- | --- | --- |
| Ai phát hiện | JVM: heap đầy | Kernel: vượt `memory.max` |
| Heap dump | Có | Không |
| Cách xử lý | Phân tích heap dump | Đo bằng NMT, giảm heap |

### Page cache và CPU cache
Kernel giữ nội dung file trong RAM (**page cache**), nên RAM "free" thấp là bình thường: nhìn cột `available`. CPU nạp theo **cache line** 64 byte.

- Container: cảnh báo theo working set, không theo usage
- Kafka, PostgreSQL dựa vào page cache của OS
- False sharing: hai biến nóng chung một cache line
- Coherence không thay `volatile`: chỉ JMM tạo happens-before

### Ghi nhớ
- Memory limit = đo bằng NMT rồi cộng 20–30% dư.
- `MaxRAMPercentage=75` phổ biến cho service web thường.
- Thêm `-XX:+ExitOnOutOfMemoryError` để JVM tự chết, được khởi động lại.
- Huge page giảm số mục TLB cần 512 lần.
### Điểm phỏng vấn
- Vì sao RSS lớn hơn `-Xmx`? → Thêm metaspace, thread, direct buffer, GC, malloc.
- `OutOfMemoryError` khác `OOMKilled`? → JVM báo heap đầy, so với kernel SIGKILL.
- Có cache coherence sao vẫn cần `volatile`? → Store buffer, JIT đổi thứ tự; cần happens-before.
### Lỗi thường gặp
- Cho JVM dùng swap: GC chạm heap bị swap, pause 50 ms thành vài giây.
- Báo động khi VSZ lớn; thứ cần theo dõi là RSS.
- Cảnh báo theo `container_memory_usage_bytes`, tưởng page cache là leak.
::::

## 1. Bộ nhớ ảo

**Ý chính:** MMU trong CPU dịch địa chỉ ảo sang vật lý theo bảng trang do kernel lập.

Cùng địa chỉ `0x2000` của A và B trỏ tới hai **frame** (khung trang vật lý) khác nhau. Bộ nhớ chia thành **trang** (page), thường 4 KB.

```mermaid
flowchart LR
  A[Process A: địa chỉ ảo 0x2000] --> PTA[Bảng trang của A]
  B[Process B: địa chỉ ảo 0x2000] --> PTB[Bảng trang của B]
  PTA --> F7[Frame vật lý số 7]
  PTB --> F3[Frame vật lý số 3]
```

- Bit của mục bảng trang (present, ghi, user mode, NX) chặn ghi vào code và chạy code từ vùng dữ liệu.
- **TLB** (translation lookaside buffer) cache các bản dịch gần đây; **huge page** (2 MB hoặc 1 GB) giảm số mục TLB cần đi 512 lần.

::::deep[Bảng trang nhiều cấp, giới hạn của TLB và transparent huge pages]
Trên x86-64, bảng trang có 4 cấp (5 cấp trên CPU mới), nên một lần dịch địa chỉ có thể tốn tới 4 lần đọc bộ nhớ. TLB chỉ có vài chục đến vài nghìn mục. Với trang 4 KB, 64 mục TLB chỉ phủ 256 KB; heap 8 GB truy cập ngẫu nhiên sẽ trượt TLB liên tục.

:::tradeoff[Transparent huge pages: bật cho JVM, tắt cho Redis và nhiều database]{level=senior}
**THP** (transparent huge pages): kernel tự gom các trang 4 KB liền nhau thành trang 2 MB.

- **JVM heap lớn:** giảm TLB miss, nhanh hơn vài phần trăm đến hơn chục phần trăm cho workload nặng bộ nhớ. Bật cho riêng JVM bằng `-XX:+UseTransparentHugePages` (khi THP ở chế độ `madvise`).
- **Redis, MongoDB, nhiều database:** khuyên **tắt**. Việc gom trang ở nền gây khựng khó lường, và với copy-on-write sau `fork()` mỗi lần ghi phải sao chép 2 MB thay vì 4 KB.
- Mặc định an toàn trên server dùng chung là `madvise`: chỉ process nào xin mới được huge page.
:::
::::

::::deep[Không có bộ nhớ ảo thì sao]
Process A ghi `x = 1` vào ô `0x2000`, process B ghi `x = 2` vào cùng ô đó, và A đọc lại thấy giá trị của B. Nhờ bit thuộc tính, kernel còn chặn user mode đọc vùng kernel. TLB giúp không phải tra bảng trang mỗi lần.
::::

### Page fault

**Ý chính:** `malloc` hay `mmap` 1 GB chỉ giữ chỗ; chạm lần đầu thì page fault, kernel cấp frame rồi chạy tiếp.

| Loại | Khi nào | Giá |
|---|---|---|
| **Minor fault** | không cần đĩa: frame mới, hoặc trang đã trong page cache | cỡ micro giây |
| **Major fault** | đọc đĩa: trang bị swap, hoặc file mmap lần đầu | hàng chục µs (NVMe) tới hàng ms (HDD) |

Đo bằng `ps -o min_flt,maj_flt -p <pid>` hoặc `pidstat -r`. Major fault liên tục là dấu hiệu thiếu RAM.

::::deep[Khởi động JVM không còn page fault trên heap]
:::til[`-XX:+AlwaysPreTouch` trả trước chi phí page fault của heap]{level=senior}
Heap chỉ thành RAM thật khi được chạm lần đầu, nên vài phút đầu sau khởi động latency cao hơn. `-XX:+AlwaysPreTouch` bắt JVM chạm toàn bộ heap lúc khởi động: chậm hơn vài giây với heap vài chục GB, nhưng RSS bằng heap ngay từ đầu, không page fault lúc phục vụ. Nếu container không đủ RAM, nó chết ngay khi khởi động chứ không chết giữa giờ cao điểm.
:::
::::

## 2. Khi cần nhiều hơn RAM: overcommit, swap và OOM killer

**Ý chính:** Linux cho xin quá RAM (overcommit); RAM cạn thì kernel thu hồi dần tới OOM killer.

:::pitfall[Bộ nhớ ảo không phải là "RAM cộng swap"]{level=mid}
Process x86-64 có tới 128 TB địa chỉ ảo; JVM `-Xmx1g` có VSZ vài GB nhưng RSS vài trăm MB. RAM cộng swap chỉ giới hạn bộ nhớ **đã chạm và chưa bỏ được**: theo dõi RSS, container thì working set.
:::

`vm.overcommit_memory`: 0 là heuristic (mặc định), 1 là luôn đồng ý, 2 là nghiêm ngặt. RAM cạn thì kernel **thu hồi** theo thứ tự:

| Bước | Kernel làm gì |
| --- | --- |
| 1 | Bỏ **page cache** sạch, ghi trang dirty về đĩa |
| 2 | Đẩy trang **anonymous** (heap, stack) ra **swap**; `vm.swappiness` (mặc định 60) chỉnh ưu tiên 1 và 2 |
| 3 | **OOM killer** SIGKILL process có `oom_score` cao nhất |

:::pitfall[Swap và garbage collector là cặp đôi tệ nhất]{level=senior}
GC duyệt phần lớn heap, chạm trang đã ra swap là hàng nghìn major fault: pause 50 ms thành vài giây. Tắt swap hoặc đặt `vm.swappiness` rất thấp; Kubernetes mặc định chạy node không swap.
:::

Trong container, giới hạn là `memory.max` của cgroup (`resources.limits.memory` của Kubernetes). Vượt thì OOM killer chạy **trong cgroup đó**: pod `OOMKilled`, exit code 137.

| | `java.lang.OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
|---|---|---|
| Ai phát hiện | JVM: heap đầy sau GC | Kernel: RSS cgroup vượt `memory.max` |
| Heap dump | có (`-XX:+HeapDumpOnOutOfMemoryError`) | không: SIGKILL |
| Nguyên nhân | leak trên heap, `-Xmx` nhỏ | heap + ngoài heap vượt limit |
| Xử lý | phân tích heap dump | giảm heap so với limit, đo bằng NMT |

::::deep[Overcommit, swap và OOM chi tiết]
- Bảng đầy đủ: OOM của JVM có stack trace; với SIGKILL, JVM không kịp làm gì. Nguyên nhân thường gặp của `OOMKilled` là heap cộng bộ nhớ ngoài heap vượt limit.
- VSZ của JVM vài GB vì giữ chỗ cho heap, metaspace, code cache, stack của từng thread.
- Câu hay gặp "bộ nhớ ảo = bộ nhớ vật lý + swap" dễ gây hiểu nhầm: 128 TB lớn hơn RAM cộng swap rất nhiều.
- VSZ là virtual size; RSS là bộ nhớ thật đang dùng. Trang ảo có thể nạp từ RAM, swap, hoặc chính file trên đĩa (code chương trình, file mmap). Đừng báo động khi VSZ lớn.
- Trang page cache chưa sửa đọc lại từ đĩa được nên bỏ được; trang anonymous là trang không có file đứng sau. `oom_score` cao nhất gần như là process dùng nhiều RAM nhất.
- Swap hợp với dữ liệu ít dùng, như trang của một daemon ngủ cả ngày; heap JVM thì ngược lại (nhất là full GC hoặc pha marking). Muốn "có chỗ dư" thì dư ở RAM và giới hạn heap cho đúng.
- cgroup là nhóm process kernel giới hạn tài nguyên chung.
- Exit 137 là một "chữ ký" nhận ra nhanh mẫu sự cố khi trực; bảng tám mẫu sự cố backend ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).
::::

## 3. JVM trong container: heap chỉ là một phần

**Ý chính:** RSS = heap + vài trăm MB ngoài heap; heap mặc định = 25% limit, đo bằng Native Memory Tracking (NMT).

| Vùng | Ghi chú |
| --- | --- |
| **Heap** (`-Xmx`) | |
| **Metaspace** | Metadata của class; Spring Boot lớn 100–200 MB |
| **Code cache** | Code JIT, tối đa 240 MB mặc định |
| **Thread stack** | Giữ chỗ 1 MB ảo mỗi thread, dùng thật vài trăm KB |
| **Direct buffer** | `ByteBuffer.allocateDirect`, Netty, client Kafka; cả vùng mmap |
| GC và `malloc` | Remembered set, card table của G1 (vài phần trăm heap); glibc arena, thư viện native |

Kiểm chứng 25% (`MaxRAMPercentage=25`) trong container `-m 512m` (JDK 21):

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 134217728       # 128 MB = 25% của 512 MB
$ java -XX:MaxRAMPercentage=75 -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 402653184       # 384 MB
```

Thí nghiệm NMT bên dưới: heap commit 8 MB mà RSS đã 152 MB. Xem **committed** và RSS; reserved gần 2 GB chỉ là giữ chỗ.

::::deep[Thí nghiệm NMT: 64 MB direct buffer và 200 thread trong container 512 MB]
Chương trình thử có heap tối đa 128 MB, cấp 64 MB direct buffer và 200 thread đang ngủ, chạy trong container `-m 512m`:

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

"Other" 64 MB là direct buffer. 213 thread **giữ chỗ** 425 MB nhưng chỉ **commit** 22 MB.
::::

:::tradeoff[Đặt heap bao nhiêu phần trăm memory limit]{level=senior}
| Cách | Khi nào | Nhược |
| --- | --- | --- |
| Mặc định 25% | An toàn | Phí: pod 2 GB chỉ có heap 512 MB |
| `MaxRAMPercentage=75` | Service web thường | Thiếu khi nhiều direct memory hoặc thread |
| `-Xmx` cố định (`-Xmx1g`, limit 1,5 GB) | Đã đo | Đổi limit phải sửa hai chỗ |

Đo với tải thật (RSS/working set, NMT), limit = số đo + 20–30%. Thêm `-XX:+ExitOnOutOfMemoryError`, và `-XX:MaxDirectMemorySize` nếu nhiều direct memory.
:::

::::deep[Chi tiết các vùng ngoài heap và cờ JVM]
- Direct memory nhiều: Netty, gRPC, client Kafka batch lớn.
- 25% còn lại với `MaxRAMPercentage=75` đủ cho metaspace, code cache, vài trăm thread và GC.
- `-XX:+ExitOnOutOfMemoryError` để JVM tự chết và được khởi động lại thay vì chạy dở dang sau OOM.
- Đặt cờ này vào image ở đâu, Dockerfile nhiều stage và cách đọc `OOMKilled`: [Docker cho Spring Boot](/posts/docker-cho-spring-boot).
::::

## 4. Page cache và mmap

**Ý chính:** kernel giữ nội dung file trong RAM, nên RAM "trống" gần như luôn là page cache, và đó là điều tốt.

| | Kernel làm gì |
| --- | --- |
| **Đọc** | Đĩa → page cache → buffer ứng dụng; lần sau không chạm đĩa |
| **Ghi** | `write()` sửa trang trong cache, đánh dấu dirty; xuống đĩa sau vài giây, trừ khi `fsync()` |

```text
$ free -m
               total   used   free  shared  buff/cache  available
Mem:           15890   6120    212     150        9558       9310
```

Nhìn **available** (gồm page cache bỏ được), không phải **free**: máy trên còn khoảng 9 GB.

PostgreSQL và Kafka dựa hẳn vào page cache; vì vậy đừng cho JVM của broker Kafka heap quá lớn.

:::pitfall[Page cache được tính vào bộ nhớ của container]{level=senior}
Service ghi file lớn có `container_memory_usage_bytes` sát limit dù heap ổn định, trông như leak. Cảnh báo theo **working set** (`container_memory_working_set_bytes` = usage trừ inactive file), con số kubelet dùng khi evict pod. Dirty page và `tmpfs` (`emptyDir` với `medium: Memory`) thì không bỏ được, vẫn có thể OOMKilled.
:::

**mmap** ánh xạ file vào không gian địa chỉ: đọc mảng byte là đọc page cache, không syscall `read`, không sao chép. Java có `FileChannel.map()` trả `MappedByteBuffer`.

::::deep[mmap trong Kafka, Lucene và cái giá phải trả]
Kafka mmap file index; Lucene (Elasticsearch, OpenSearch) mmap các segment, nên Elasticsearch yêu cầu `vm.max_map_count` ít nhất 262144.

Đổi lại, lỗi I/O trên vùng mmap hiện ra dưới dạng `SIGBUS` thay vì `IOException`, và trang bị đẩy khỏi cache gây major fault ngay trong thread đang xử lý request.
::::

::::deep[Page cache trong cgroup và Kafka]
| Hệ thống | Dựa vào page cache thế nào |
| --- | --- |
| **PostgreSQL** | `shared_buffers` khoảng 25% RAM, phần còn lại cho OS (`effective_cache_size` báo planner) |
| **Kafka** | Ghi log tuần tự vào page cache, consumer theo kịp đọc lại từ đó ([Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben)); đừng cho broker heap quá lớn |

- Trong cgroup, page cache do process trong container đọc hoặc ghi được tính vào bộ nhớ container; kernel thu hồi page cache sạch trước khi OOM kill.
- Kafka gần như không chạm đĩa khi consumer theo kịp; RAM để cho page cache có giá trị hơn heap của broker.
::::

## 5. Cache của CPU và memory model

**Ý chính:** RAM chậm hơn L1 khoảng 100 lần nên mỗi core giữ bản sao theo cache line; Java Memory Model quy định khi nào thread khác chắc chắn thấy.

L1, L2 riêng từng core, L3 dùng chung. **Cache line** 64 byte trên x86 và đa số ARM server: duyệt mảng tuần tự một lần nạp 8 phần tử `long`, còn `LinkedList` rải rác thì mỗi bước một cache miss. **Cache coherence** giữ bản sao nhất quán theo từng line.

::::deep[Bảng độ trễ các tầng bộ nhớ, cache coherence và store buffer]
| Tầng | Kích thước thường gặp | Độ trễ xấp xỉ |
|---|---|---|
| Thanh ghi | vài chục giá trị | dưới 1 ns |
| L1 (riêng mỗi core) | 32–128 KB | ~1 ns |
| L2 (riêng mỗi core hoặc cụm core) | 256 KB – vài MB | ~3–5 ns |
| L3 (chung) | vài MB – vài chục MB | ~10–20 ns |
| RAM | GB | ~80–100 ns |
| Đọc 4 KB ngẫu nhiên từ SSD NVMe | | ~20–100 µs |

Khi nhiều core giữ bản sao của cùng một cache line, chúng có thể thấy giá trị khác nhau. Giao thức coherence (MESI và các biến thể) xử lý việc này: trước khi một core ghi vào line, bản sao ở core khác bị đánh dấu không hợp lệ.

Nhưng để chạy nhanh, mỗi core còn có **store buffer** (hàng chờ ghi trước khi vào cache), và cả CPU lẫn JIT đều được phép đổi thứ tự lệnh. Vì thế một thread có thể chưa thấy giá trị thread khác vừa ghi.
::::

**Java Memory Model**: `volatile`, `synchronized`, `final` và `java.util.concurrent` chèn memory barrier (cấm đổi thứ tự qua nó) để tạo quan hệ happens-before ([race condition, volatile và deadlock](/posts/race-condition-volatile-deadlock)).

::::deep[Memory model ở tầng phần cứng]
- "Memory model" ở tầng phần cứng là nói về tầng cache giữa CPU và RAM.
- Duyệt mảng tuần tự nhanh còn vì bộ prefetch đoán được bước tiếp.
- Chip Apple M báo cache line 128 byte.
::::

### False sharing

**Ý chính:** hai thread ghi hai biến khác nhau chung một cache line làm mất hiệu lực line của nhau, chậm như tranh một biến.

Chữa: padding tách ra line khác, hoặc `@Contended`.

::::deep[LongAdder và @Contended trong JDK]
Giống hai người viết hai câu khác nhau trên cùng một tờ giấy: mỗi lần ai viết, người kia phải đưa tờ giấy sang.

:::til[`LongAdder` chống false sharing bằng `@Contended`]{level=senior}
`LongAdder` chia bộ đếm thành nhiều ô (`Cell`), mỗi thread cộng vào một ô, khi đọc thì cộng tất cả lại. Lớp `Cell` được đánh dấu `@jdk.internal.vm.annotation.Contended`, nên JVM chèn padding (mặc định 128 byte) quanh nó để các ô không chung cache line.

Code ứng dụng cũng dùng được annotation này, nhưng phải mở bằng `--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` và `-XX:-RestrictContended`. Thực tế, dùng `LongAdder` thay `AtomicLong` cho bộ đếm metric bị nhiều thread ghi thường là đủ.
:::
::::


## Bài tập

### Bài 1: Tính memory limit cho một service Spring Boot

**Đề.** Service Spring Boot (Tomcat, Hibernate, client Kafka) dưới tải thật: dữ liệu sống trên heap sau full GC ~400 MB, metaspace 160 MB, ~250 thread, client Kafka và Netty của WebClient dùng ~100 MB direct memory. Đặt `-Xmx` và memory limit, giải thích.

::::deep[Lời giải Bài 1: cộng từng phần, ra limit 2 GiB]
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

Cộng khoảng 20% dư: limit **2 GiB**, `-Xmx1g` (hoặc `MaxRAMPercentage=50`), request bằng limit. Kiểm chứng bằng load test, so NMT với working set của pod. Nếu working set tăng mãi trong khi heap ổn định, nghi leak ngoài heap (direct buffer, số thread tăng dần, glibc arena; thử `MALLOC_ARENA_MAX=2`). Rò rỉ ngoài heap thường chỉ lộ ra sau vài giờ, nên cần soak test như trong [Performance test](/posts/performance-test-load-stress-soak).
::::

### Bài 2: Đo false sharing

**Đề.** Hai thread, mỗi thread tăng `volatile long` riêng 200 triệu lần. So hai biến nằm sát nhau với chèn padding 56 byte ở giữa. (Apple M4: padding nhanh gấp khoảng 3 lần; máy ảo 2 vCPU gần như không khác.)

::::deep[Lời giải Bài 2: code, số đo trên Apple M4 và máy ảo 2 vCPU]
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

**Giải thích.**

- Máy thật: padding nhanh gấp khoảng 3 lần vì hai core không còn giành nhau một cache line.
- Máy ảo 2 vCPU: gần như không khác. Nhiều khả năng hai vCPU không được giữ trên hai core vật lý riêng, hoặc hypervisor xếp chúng xen kẽ trên cùng một core, nên không có hai core thật cùng ghi.
- Lưu ý: JVM được phép sắp xếp lại field, nên padding bằng field không được đảm bảo (`@Contended` mới là cách chính thức). Apple M4 báo cache line 128 byte nên pad 128 byte mới chắc chắn. Đây là benchmark tay, không có JMH, chỉ tin vào bậc độ lớn.
- Bài học: false sharing chỉ đáng lo ở biến bị nhiều thread **ghi** rất dày (bộ đếm, chỉ số hàng đợi); với code nghiệp vụ thông thường thì không.
::::

## Ghi nhớ

- [ ] MMU dịch qua bảng trang, TLB cache bản dịch; minor fault không chạm đĩa, major fault có.
- [ ] VSZ lớn không đáng lo; thu hồi: page cache → swap → OOM killer.
- [ ] `OutOfMemoryError` có heap dump; `OOMKilled` (exit 137) thì không.
- [ ] JVM không dùng swap: GC chạm trang bị swap thì pause vài giây.
- [ ] Memory limit = heap + metaspace + code cache + stack + direct + GC + malloc, cộng 20–30%.
- [ ] False sharing: biến ghi dày chung cache line; coherence không thay được `volatile`.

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
