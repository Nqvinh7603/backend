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

Pod Spring Boot có giới hạn 1 GiB, chạy với `-Xmx1g`. Tối nào đông khách nó cũng khởi động lại một lần. Dashboard vẽ heap chỉ 600 MB, trong log không có `OutOfMemoryError`, cũng không có heap dump. Kubernetes chỉ ghi đúng một chữ: `OOMKilled`, exit code 137.

137 là 128 cộng 9, tức process bị kernel gửi tín hiệu số 9, SIGKILL. JVM không được báo trước và không kịp ghi gì. Khi heap đầy, chính JVM là bên phát hiện, nó ném `OutOfMemoryError` và ghi được heap dump. Ở đây heap chưa đầy, nhưng cả process đã vượt mức cho phép.

## 1 GiB đi đâu hết

Heap chỉ là phần chứa object của bạn. JVM còn cần chỗ cho mô tả class (metaspace), mã máy do JIT sinh ra, stack của từng thread, buffer của Netty hay client Kafka, và sổ sách của garbage collector. Kernel cộng tất cả lại, con số đó gọi là RSS.

Đừng đoán từng phần, JVM tự khai được. Bật Native Memory Tracking rồi hỏi:

```text
$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # xem cột committed, không xem reserved
Java Heap   committed=512MB
Metaspace   committed=160MB
Thread      committed=125MB              # 250 thread
Other       committed=100MB              # direct buffer
```

Bốn dòng này đã gần 900 MB, dù heap mới có 512. Với `-Xmx1g`, heap có quyền lớn tới bằng cả giới hạn của pod, nên chuyện vượt chỉ là vấn đề thời gian. Đường 600 MB trên dashboard cũng dễ làm mình yên tâm nhầm: đó là phần đang chứa object, còn những trang nhớ heap đã từng chạm tới thì thường chưa trả lại cho kernel.

## Đặt con số nào

Không khai gì thì JVM lấy 25% giới hạn của container làm heap:

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # trong container -m 512m
   size_t MaxHeapSize = 134217728        # 128 MB = 25% limit
```

An toàn, nhưng phí. Pod 2 GB mà heap chỉ có 512 MB. Với web service thường, mình đặt `-XX:MaxRAMPercentage=75` rồi chạy tải và đo lại. Nó đi theo giới hạn của pod nên đổi một chỗ là đủ. App có vài trăm thread hoặc dùng nhiều direct buffer thì 75 là quá tay, hạ xuống.

Pod càng nhỏ thì tỉ lệ này càng khó đúng, vì metaspace của Spring Boot vẫn cần 100–200 MB dù heap lớn hay bé. Pod 512 MB chừa 25% ra được 128 MB, thường không đủ. Khi đó cộng từng phần như ở Bài 1.

Thêm hai cờ. `-XX:MaxDirectMemorySize` để buffer ngoài heap có trần. `-XX:+ExitOnOutOfMemoryError` để lúc heap đầy thật thì JVM thoát hẳn cho pod khởi động lại.

## Kernel xoay xở ra sao trước khi phải tắt ai

Mỗi process thấy một dãy địa chỉ của riêng nó, gọi là bộ nhớ ảo. Kernel giữ một bảng nối từng trang 4 KB trong đó với RAM thật, và chỉ cấp RAM khi trang được chạm tới lần đầu. Vì vậy cột VSZ hay `reserved` có thể lên hàng chục GB mà chẳng sao. Số cần lo là RSS.

Tới lúc RAM cạn, kernel đi theo thứ tự này:

```mermaid
flowchart LR
  P["Process: địa chỉ ảo"] --> M["MMU + bảng trang"]
  M --> R["RAM vật lý"]
  R -->|"cạn"| C["bỏ page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

Nó bỏ page cache trước, tức phần RAM đang giữ nội dung file, vì cần thì đọc lại từ đĩa được. Sau đó nó đẩy bớt trang nhớ của các process ra swap trên đĩa. Hết cách mới chọn một process để tắt.

Với JVM thì swap còn tệ hơn bị tắt. Garbage collector phải đi qua cả heap, gặp trang nào nằm ở swap là chờ đĩa, và một lần dừng 50 ms thành vài giây. Máy chạy JVM nên tắt swap.

## Còn 212 MB trống mà không thiếu RAM

Trong lúc tìm lỗi, có người chạy `free -m` trên node rồi đề nghị mua thêm RAM:

```text
$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
```

Cột `free` chỉ có 212, nhưng 9.558 MB ở `buff/cache` phần lớn là page cache. Linux thấy RAM rảnh thì dùng để giữ file đã đọc, ai cần thì nó nhường. Cột phải xem là `available`, còn hơn 9 GB. PostgreSQL và Kafka chạy nhanh phần lớn nhờ cái cache này, nên trên máy của Kafka đừng cho JVM heap quá lớn.

Trong container cũng có bẫy y như vậy. Page cache được tính vào `container_memory_usage_bytes`, nên một app đọc nhiều file trông như đang leak. Đặt cảnh báo theo `container_memory_working_set_bytes`, con số mà kubelet dùng khi quyết định đuổi pod.

## Bài tập

### Bài 1: Tính giới hạn cho một service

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

Thêm 20% dự phòng thì ra giới hạn `2Gi`, giữ `-Xmx1g`. Heap gấp 2,5 lần dữ liệu sống để garbage collector có chỗ thở. Chạy thật một tuần rồi so lại với NMT và working set, vì mấy con số trên vẫn là ước lượng.
::::

### Bài 2: 15 phút đầu với pod ở đầu bài

Quay lại pod bị tắt mỗi tối: `Reason: OOMKilled, Exit Code: 137`, heap 600 MB, `-Xmx1g`, giới hạn `1Gi`. Khách đang bị ảnh hưởng. Bạn làm gì ngay, và tuần này làm gì để nó không quay lại?

::::deep[Lời giải Bài 2]
Ngay lúc này, nâng giới hạn lên `1.5Gi`. Node không còn chỗ thì hạ `-Xmx` xuống 700m, chấp nhận garbage collector chạy nhiều hơn. Cả hai chỉ để pod ngừng khởi động lại.

Trong tuần, bật NMT, đo từng phần vào giờ đông khách, rồi đặt lại giới hạn và `-Xmx` như Bài 1. Đặt trần cho direct buffer và cảnh báo khi working set qua 85% giới hạn.

Nâng giới hạn rồi mà bộ nhớ cứ tăng tiếp nhiều ngày thì có chỗ rò ở ngoài heap. Lấy `VM.native_memory` hai lần cách nhau vài giờ, so xem dòng nào lớn lên.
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
