---
title: "Bộ nhớ ảo, page cache, swap và JVM trong container"
description: "Bộ nhớ ảo, bảng trang, TLB và page fault; overcommit, swap và OOM killer; vì sao RSS của JVM lớn hơn heap và cách tính memory limit cho container; page cache và mmap; cache của CPU, cache line, false sharing và lý do Java Memory Model tồn tại."
date: 2026-11-18
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [virtual-memory, page-cache, oom-killer, jvm-memory, false-sharing, cpu-cache]
---

> Cụm bài **Hệ điều hành cho backend**: [1. Kernel, process và thread](/posts/he-dieu-hanh-kernel-process-thread) · **2. Bộ nhớ ảo và page cache** · [3. I/O model và epoll](/posts/io-model-epoll-va-file-descriptor)

:::summary
```mermaid
flowchart LR
  P["Process: địa chỉ ảo"] --> M["MMU + bảng trang"]
  M --> R["RAM vật lý"]
  R -->|"cạn"| C["bỏ page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

- MMU dịch địa chỉ ảo qua **bảng trang**; RAM thật chỉ được cấp khi chạm lần đầu. Lo RSS, đừng lo VSZ.
- Hết RAM: kernel bỏ page cache, đẩy ra swap, rồi **OOM killer** giết process (container: exit 137).
- RSS của JVM = heap + vài trăm MB ngoài heap; heap mặc định chỉ 25% memory limit.
- RAM "free" thấp là bình thường: nhìn `available`, trong container nhìn working set.
- Hai biến ghi dày nằm chung **cache line** 64 byte làm hai thread chậm như tranh một biến (false sharing).

**Đọc tiếp nếu:** pod Java của bạn từng `OOMKilled` dù heap còn trống, hoặc bạn sắp đặt memory limit cho một service.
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

### Lazy allocation và page fault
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

## 1. Vấn đề

Pod Spring Boot limit 1 GiB, `-Xmx1g`, bị `OOMKilled` mỗi tối dù dashboard heap chỉ 600 MB. Không có heap dump, không có `OutOfMemoryError`. Cùng lúc, `free -m` trên node báo còn 212 MB "free" và có người đòi thêm RAM.

## 2. Ý chính

Mỗi process thấy **không gian địa chỉ ảo** riêng; kernel lập bảng trang ánh xạ từng trang 4 KB sang RAM thật, và chỉ cấp khi trang được chạm lần đầu (**page fault**). RAM cạn thì kernel thu hồi theo thứ tự: bỏ **page cache** sạch, đẩy trang heap ra **swap**, cuối cùng SIGKILL process. Trong container, giới hạn là `memory.max` của cgroup.

| | `OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
| --- | --- | --- |
| Ai phát hiện | JVM: heap đầy sau GC | Kernel: RSS cgroup vượt limit |
| Heap dump | có (`-XX:+HeapDumpOnOutOfMemoryError`) | không: SIGKILL |
| Nguyên nhân | leak trên heap, `-Xmx` nhỏ | heap + ngoài heap vượt limit |
| Xử lý | phân tích heap dump | giảm heap so với limit, đo bằng NMT |

### 2.1 Đặt heap bao nhiêu phần trăm limit?

RSS gồm heap cộng **metaspace** (100–200 MB cho Spring Boot), code cache, thread stack, direct buffer (Netty, client Kafka) và cấu trúc GC.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Mặc định 25% | chưa đo, muốn an toàn | pod lớn: 2 GB chỉ có heap 512 MB |
| `-XX:MaxRAMPercentage=75` | service web thường | nhiều direct memory hoặc nhiều thread |
| `-Xmx` cố định | đã đo dưới tải thật | limit hay đổi (phải sửa hai chỗ) |
| Swap cho node chạy JVM | | luôn tránh: GC chạm trang bị swap, pause 50 ms thành vài giây |

## 3. Trong Java

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # trong container -m 512m
   size_t MaxHeapSize = 134217728        # 128 MB = 25% limit

$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # xem cột committed, không xem reserved
Java Heap   committed=512MB
Class       committed=160MB              # metaspace
Thread      committed=125MB              # 250 thread
Other       committed=100MB              # direct buffer

$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
                                          # còn ~9 GB: page cache bỏ được
```

Cờ nên có: `-XX:+ExitOnOutOfMemoryError`, `-XX:MaxDirectMemorySize` nếu dùng nhiều direct buffer. Ngôn ngữ khác: Go đặt `GOMEMLIMIT` theo limit; Node.js đặt `--max-old-space-size`.

::::deep[Page cache, mmap và false sharing]
- **Page cache**: `write()` chỉ sửa trang trong RAM và đánh dấu dirty, xuống đĩa sau vài giây trừ khi `fsync()`. Lần đọc sau không chạm đĩa. PostgreSQL và Kafka dựa hẳn vào nó, nên đừng cho JVM của broker heap quá lớn.
- Page cache tính vào bộ nhớ container: cảnh báo theo `container_memory_working_set_bytes`, con số kubelet dùng khi evict pod, không theo usage.
- **mmap** (`FileChannel.map()`) ánh xạ file vào bộ nhớ: đọc mảng là đọc page cache, không syscall, không sao chép.
- **False sharing**: L1, L2 riêng từng core, đồng bộ theo cache line 64 byte. Hai thread ghi hai biến sát nhau làm mất hiệu lực line của nhau. Chữa bằng padding hoặc `@Contended`; `LongAdder` dùng cách này.
::::

## 4. Làm việc với AI

**Giao cho AI:** đọc output NMT và `kubectl describe pod`, tính bảng ngân sách bộ nhớ từ số đo, viết cảnh báo Prometheus theo working set.

**Tự kiểm trong cấu hình AI viết:**

- [ ] `-Xmx` (hoặc `MaxRAMPercentage`) chừa ít nhất 25–30% limit cho phần ngoài heap.
- [ ] Limit dựa trên số đo dưới tải thật (RSS, NMT committed), không dựa trên `-Xmx`.
- [ ] Node chạy JVM không bật swap, hoặc `vm.swappiness` rất thấp.
- [ ] Cảnh báo bộ nhớ container dùng working set, không dùng `free` hay usage.

## 5. Bài tập

### Bài 1: Tính memory limit

Service Spring Boot dưới tải thật: dữ liệu sống trên heap sau full GC ~400 MB, metaspace 160 MB, ~250 thread, ~100 MB direct memory. AI đề xuất `-Xmx1g` và limit `1Gi`. Duyệt và đưa con số của bạn.

::::deep[Lời giải Bài 1]
Limit `1Gi` bằng đúng heap thì chắc chắn `OOMKilled`. Cộng từng phần:

| Phần | Ước lượng |
| --- | --- |
| Heap (~2,5 lần dữ liệu sống) | 1.024 MB |
| Metaspace | 160 MB |
| Code cache | 80 MB |
| Thread stack (250 × ~0,5 MB) | 125 MB |
| Direct buffer (chặn bằng `MaxDirectMemorySize=128m`) | 100 MB |
| GC + malloc + khác | 160 MB |
| **Tổng** | **~1,65 GB** |

Cộng 20% dư: limit `2Gi`, `-Xmx1g`. Kiểm lại bằng NMT và working set sau một tuần chạy thật.
::::

### Bài 2: Đọc sự cố

Pod ở mục 1: `kubectl describe pod` ghi `Last State: Terminated, Reason: OOMKilled, Exit Code: 137`. Heap dashboard 600 MB, `-Xmx1g`, limit `1Gi`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** kernel giết process vì RSS vượt limit; heap 600 MB cộng metaspace, stack, direct buffer đã vượt 1 GiB. Không có heap dump vì SIGKILL không cho JVM kịp làm gì.
- **15 phút:** tăng limit lên `1.5Gi` (hoặc hạ `-Xmx` xuống 700m) để dừng restart.
- **Sửa gốc:** bật NMT, đo từng vùng dưới tải thật, đặt lại `-Xmx` và limit như Bài 1; thêm `MaxDirectMemorySize` và cảnh báo working set ở 85% limit.
::::

## Tóm tắt

- Bộ nhớ ảo cấp phát lazy: lo RSS, không lo VSZ.
- Thu hồi theo thứ tự: page cache, swap, OOM killer.
- `OutOfMemoryError` có heap dump; `OOMKilled` (exit 137) thì không.
- Memory limit = heap + ngoài heap, đo bằng NMT, cộng 20–30%.
- JVM và swap không hợp nhau; RAM "free" thấp là bình thường.

Đọc thêm: [I/O model và epoll](/posts/io-model-epoll-va-file-descriptor).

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
