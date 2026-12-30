---
title: "Bộ nhớ ảo, page cache, swap và JVM trong container"
description: "Pod giới hạn 1 GiB, heap mới dùng 600 MB, vậy mà tối nào cũng bị tắt và không để lại dấu vết gì. Phần còn lại nằm ngoài heap. Đo nó ra sao, đặt giới hạn bao nhiêu, và vì sao server báo còn 212 MB trống mà vẫn ổn."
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
Kernel tính tổng bộ nhớ của cả process, trong đó heap chỉ là một phần, nên đặt `-Xmx` bằng giới hạn của container là chắc chắn có ngày bị tắt. Đo phần ngoài heap bằng Native Memory Tracking rồi mới đặt con số. Còn cột "free" thấp trên Linux là bình thường, hãy nhìn cột "available".
:::

::::sheet
### Bộ nhớ ảo, bảng trang và TLB
Mỗi process có một dãy địa chỉ riêng gọi là **bộ nhớ ảo**. MMU trong CPU dùng bảng trang để đổi địa chỉ ảo sang địa chỉ vật lý, còn TLB giữ các kết quả vừa đổi.

```mermaid
flowchart TD
  A["Process A: 0x2000"] --> PA["Bảng trang của A"]
  B["Process B: 0x2000"] --> PB["Bảng trang của B"]
  PA --> F7["Frame vật lý số 7"]
  PB --> F3["Frame vật lý số 3"]
```

### Page fault và cách kernel cấp RAM
`malloc` 1 GB chỉ giữ địa chỉ, lần đầu chạm vào trang mới gây page fault và được cấp RAM. Vì vậy cần theo dõi **RSS**, còn VSZ lớn là bình thường.

| Loại | Khi nào | Giá |
| --- | --- | --- |
| Minor fault | Không cần đĩa | Micro giây |
| Major fault | Đọc đĩa: swap, mmap lần đầu | Chục µs tới ms |

### Kernel thu hồi RAM và OOM killer
Linux cho process xin nhiều bộ nhớ hơn RAM đang có (overcommit). Khi RAM cạn, kernel thu hồi theo thứ tự dưới đây rồi mới tắt process.

- Bỏ page cache sạch, ghi dirty page về đĩa
- Đẩy trang anonymous (heap, stack) ra swap
- **OOM killer** gửi SIGKILL cho process có `oom_score` cao nhất
- Container bị tắt ghi `OOMKilled`, exit code 137, không có heap dump

### Bộ nhớ của JVM trong container
RSS của JVM gồm heap, metaspace, code cache, thread stack, direct buffer, GC và malloc. Mặc định heap tối đa bằng 25% memory limit.

| | `OutOfMemoryError` | `OOMKilled` |
| --- | --- | --- |
| Ai phát hiện | JVM: heap đầy | Kernel: vượt `memory.max` |
| Heap dump | Có | Không |
| Cách xử lý | Phân tích heap dump | Đo bằng NMT, giảm heap |

### Page cache và cache line của CPU
Kernel giữ nội dung file trong RAM, gọi là **page cache**, nên cột `free` thấp là bình thường và cần xem cột `available`. CPU nạp dữ liệu theo cache line 64 byte.

- Với container, đặt cảnh báo theo working set
- Kafka và PostgreSQL đọc nhanh nhờ page cache
- False sharing là hai biến hay được ghi nằm chung một cache line
- Cache coherence không thay được `volatile`

### Ghi nhớ
- Đặt memory limit bằng số đo từ NMT cộng 20–30% dự phòng.
- `MaxRAMPercentage=75` phổ biến cho web service thường.
- Thêm `-XX:+ExitOnOutOfMemoryError` để JVM thoát khi heap đầy và được khởi động lại.
- Huge page 2 MB cần ít mục TLB hơn trang 4 KB 512 lần.
### Điểm phỏng vấn
- Vì sao RSS lớn hơn `-Xmx`? → RSS còn tính metaspace, thread stack, direct buffer, GC, malloc.
- `OutOfMemoryError` khác `OOMKilled`? → JVM báo heap đầy, còn `OOMKilled` là kernel gửi SIGKILL.
- Có cache coherence sao vẫn cần `volatile`? → Store buffer và JIT có thể đổi thứ tự, `volatile` tạo happens-before.
### Lỗi thường gặp
- Cho JVM dùng swap làm GC phải chờ đĩa, pause 50 ms thành vài giây.
- Cảnh báo theo VSZ, trong khi cần theo dõi RSS.
- Cảnh báo theo `container_memory_usage_bytes` rồi nhầm page cache là memory leak.
::::

Pod Spring Boot có giới hạn 1 GiB, chạy với `-Xmx1g`, và tối nào đông khách cũng khởi động lại một lần. Heap chỉ 600 MB, log không có `OutOfMemoryError`, không có heap dump. Kubernetes ghi `OOMKilled`, exit code 137: 128 cộng 9, tức kernel gửi tín hiệu số 9, SIGKILL. Heap chưa đầy, nhưng cả process đã vượt mức cho phép.

## RSS của JVM gồm heap và các phần ngoài heap

**Kernel tính RSS, tổng RAM thật của cả process, nên heap chưa đầy mà pod vẫn có thể vượt giới hạn.**

Bật Native Memory Tracking rồi chạy `jcmd` để xem số của từng phần:

```text
$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # xem cột committed, không xem reserved
Java Heap   committed=512MB
Metaspace   committed=160MB
Thread      committed=125MB              # 250 thread
Other       committed=100MB              # direct buffer
```

Metaspace chứa mô tả class, direct buffer là buffer của Netty hay client Kafka. Bốn dòng này đã gần 900 MB dù heap mới có 512, nên `-Xmx1g` trong pod 1 GiB sớm muộn cũng vượt.

Số 600 MB trên dashboard chỉ là phần đang chứa object. Những trang nhớ heap đã từng chạm tới thường chưa trả lại cho kernel.

## Đặt MaxRAMPercentage cho JVM trong container

**Web service thường thì đặt heap bằng 75% giới hạn của pod, rồi chạy tải và đo lại.**

Không cấu hình thì JVM chỉ lấy 25% giới hạn của container làm heap:

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # trong container -m 512m
   size_t MaxHeapSize = 134217728        # 128 MB = 25% limit
```

| Trường hợp | Đặt heap |
| --- | --- |
| Web service thường | `-XX:MaxRAMPercentage=75`, tự đi theo giới hạn của pod |
| Vài trăm thread hoặc nhiều direct buffer | Thấp hơn 75 |
| Pod nhỏ, ví dụ 512 MB | Cộng từng phần như ở Bài 1. Chừa 25% chỉ được 128 MB, mà riêng metaspace của Spring Boot cần 100–200 MB |

Nên thêm `-XX:MaxDirectMemorySize` để giới hạn direct buffer, và `-XX:+ExitOnOutOfMemoryError` để JVM thoát hẳn khi heap đầy thật, cho pod khởi động lại.

## Bộ nhớ ảo và thứ tự kernel thu hồi RAM

**Kernel chỉ cấp RAM thật khi một trang nhớ được chạm tới lần đầu, nên hãy theo dõi RSS, đừng lo VSZ lớn.**

Bộ nhớ ảo là dãy địa chỉ riêng của mỗi process, chia thành trang 4 KB. Cột VSZ hay `reserved` lên hàng chục GB cũng không gây hại. Khi RAM cạn, kernel đi theo thứ tự này:

```mermaid
flowchart LR
  P["Process: địa chỉ ảo"] --> M["MMU + bảng trang"]
  M --> R["RAM vật lý"]
  R -->|"cạn"| C["bỏ page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

1. Bỏ page cache, phần RAM giữ nội dung file, vì cần thì đọc lại từ đĩa được.
2. Đẩy bớt trang nhớ của các process ra swap trên đĩa.
3. Vẫn không đủ thì chọn một process để tắt.

Máy chạy JVM nên tắt swap. Garbage collector phải đi qua cả heap, gặp trang nào nằm ở swap là chờ đĩa, và một lần dừng 50 ms thành vài giây.

## Cột free thấp do page cache, cần xem cột available

**Cột `free` thấp là bình thường, vì Linux dùng RAM rảnh để giữ file đã đọc. RAM còn dùng được nằm ở cột `available`.**

Có người chạy `free -m` trên node rồi đề nghị mua thêm RAM:

```text
$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
```

| Chỗ xem | Đừng dựa vào | Hãy xem |
| --- | --- | --- |
| Server | `free`: 212 MB | `available`: hơn 9 GB |
| Container | `container_memory_usage_bytes`: tính cả page cache, app đọc nhiều file trông như đang leak | `container_memory_working_set_bytes`: kubelet dùng số này khi quyết định đuổi pod |

PostgreSQL và Kafka chạy nhanh phần lớn nhờ page cache, nên trên máy của Kafka đừng cho JVM heap quá lớn.

## Bài tập

### Bài 1: Tính memory limit cho service Spring Boot

Service Spring Boot, đo dưới tải thật: dữ liệu còn sống trên heap sau full GC khoảng 400 MB, metaspace 160 MB, chừng 250 thread, chừng 100 MB direct memory. AI đề xuất `-Xmx1g` với giới hạn `1Gi`. Bạn đề xuất con số nào, và cộng ra từ đâu?

::::deep[Lời giải Bài 1]
Giới hạn bằng đúng heap thì sẽ gặp lại chuyện ở đầu bài. Cộng từng phần:

| Phần | Ước lượng |
| --- | --- |
| Heap (~2,5 lần dữ liệu sống) | 1.024 MB |
| Metaspace | 160 MB |
| Code cache | 80 MB |
| Thread stack (250 × ~0,5 MB) | 125 MB |
| Direct buffer (chặn bằng `MaxDirectMemorySize=128m`) | 100 MB |
| GC, malloc, phần khác | 160 MB |
| Tổng | ~1,65 GB |

Thêm 20% dự phòng thì ra giới hạn `2Gi`, giữ `-Xmx1g`. Heap gấp 2,5 lần dữ liệu sống để garbage collector không phải chạy quá thường xuyên. Chạy thật một tuần rồi so lại với NMT và working set, vì mấy con số trên vẫn là ước lượng.
::::

### Bài 2: Xử lý pod bị OOMKilled mỗi tối

Quay lại pod bị tắt mỗi tối: `Reason: OOMKilled, Exit Code: 137`, heap 600 MB, `-Xmx1g`, giới hạn `1Gi`. Khách đang bị ảnh hưởng. Bạn làm gì ngay, và tuần này làm gì để nó không quay lại?

::::deep[Lời giải Bài 2]
Ngay lúc này, nâng giới hạn lên `1.5Gi`. Node không còn chỗ thì hạ `-Xmx` xuống 700m, chấp nhận garbage collector chạy nhiều hơn. Cả hai chỉ để pod ngừng khởi động lại.

Trong tuần, bật NMT, đo từng phần vào giờ đông khách, rồi đặt lại giới hạn và `-Xmx` như Bài 1. Giới hạn direct buffer và đặt cảnh báo khi working set qua 85% giới hạn.

Nâng giới hạn rồi mà bộ nhớ cứ tăng tiếp nhiều ngày thì có memory leak ở ngoài heap. Lấy `VM.native_memory` hai lần cách nhau vài giờ, so xem dòng nào lớn lên.
::::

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
