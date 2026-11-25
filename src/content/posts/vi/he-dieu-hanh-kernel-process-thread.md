---
title: "Hệ điều hành cho backend: kernel, system call, process và thread"
description: "Kernel và system call, user mode và kernel mode, process, thread và PCB, context switch, scheduler của Linux, và cách chúng hiện ra trong JVM và container: thread 1:1, virtual thread, CPU quota, PID 1 và SIGTERM."
date: 2026-11-18
area: concurrency
level: mid
kind: concept
series: backend-advanced
tags: [kernel, system-call, process, context-switch, linux-scheduler, cgroups]
---

> Cụm bài **Hệ điều hành cho backend**: **1. Kernel, process và thread** · [2. Bộ nhớ ảo và page cache](/posts/bo-nho-ao-page-cache-va-jvm) · [3. I/O model và epoll](/posts/io-model-epoll-va-file-descriptor)

OS hiện ra khi có sự cố: load average 40 mà CPU rảnh, `unable to create native thread` dù heap còn trống, pod bị throttle dù CPU usage thấp, request bị cắt mỗi lần deploy. Bài này nối kernel, process, thread và scheduler với JVM và container; nên đọc trước [Thread trong Java](/posts/thread-va-concurrency-co-ban).

:::summary
- System call là một **trap**, không phải ngắt phần cứng; ~100 ns đến vài µs, cái hại là gọi quá dày.
- Với Linux, thread chỉ là một task (`task_struct`) dùng chung bảng trang; platform thread Java là 1:1, virtual thread là M:N.
- Context switch: trực tiếp 1–5 µs, gián tiếp (cache, TLB nguội) thường lớn hơn.
- Load average trên Linux đếm cả task chờ đĩa (`D`), nên load cao chưa chắc là thiếu CPU.
- CPU limit là quota theo chu kỳ 100 ms: usage trung bình thấp vẫn bị throttle, tăng p99.
- Bẫy số 1: `ENTRYPOINT` dạng shell khiến `sh` là PID 1, Java không nhận SIGTERM.

**Hình dung:** kernel là quầy lễ tân toà nhà: khách (ứng dụng) phải ra quầy (system call), lễ tân quyết định ai dùng phòng họp (CPU) bao lâu.
:::

::::sheet
### Kernel làm gì
**Kernel** là lõi hệ điều hành, chạy quyền cao nhất và là phần duy nhất chạm thẳng phần cứng. Ứng dụng nhờ kernel qua **system call**.

- Trừu tượng hoá: app gọi `read(fd, buf, n)`, driver lo phần cứng
- Bảo vệ: app lỗi chỉ chết một mình
- Chia sẻ: hàng trăm process dùng chung vài core
- Linux là monolithic: scheduler, network, driver đều trong kernel

### System call
Ứng dụng chạy ở **user mode**, CPU từ chối lệnh đặc quyền. System call là một **trap** (chuyển sang kernel mode có chủ đích), không phải ngắt phần cứng; mỗi lần ~100 ns đến vài µs.

```mermaid
sequenceDiagram
  participant App as Ứng dụng
  participant Libc as glibc
  participant K as Kernel
  App->>Libc: read(fd, buf, 4096)
  Libc->>K: lệnh syscall
  K-->>Libc: sysret, số byte
  Libc-->>App: kết quả hoặc errno
```

### Process và thread
Process có bộ nhớ riêng; thread chạy bên trong và dùng chung bộ nhớ đó. Với Linux, cả hai đều là **`task_struct`**; platform thread Java là **1:1** với thread OS.

| | Process | Thread |
| --- | --- | --- |
| Không gian địa chỉ | Riêng | Chung |
| Một bên lỗi | Bên kia không sao | Có thể chết cả process |
| Context switch | Đổi bảng trang, mất TLB | Không đổi bảng trang |

### Context switch và load average
Đổi thread tốn **1–5 µs** trực tiếp, thêm phần cache nguội. **Load average** trên Linux đếm cả task chờ đĩa (`D`), nên load cao chưa chắc thiếu CPU.

```bash
vmstat 1                  # cs: switch/giây, r: chờ CPU
pidstat -w -t -p <pid> 1  # voluntary và involuntary
top -H -p <pid>           # %CPU từng thread Java
```

### CPU quota trong container
CPU limit là **quota theo chu kỳ 100 ms**: `limits.cpu: 1` cho cả container 100 ms CPU mỗi chu kỳ. Một đợt GC song song dùng hết sớm, cả pod bị **throttle** tới chu kỳ sau.

```mermaid
flowchart TD
  A["limits.cpu: 1 → cpu.max 100000 100000"] --> B["8 thread chạy song song"]
  B --> C["Hết 100 ms quota sau 12,5 ms"]
  C --> D["Đóng băng tới chu kỳ sau"]
  D --> E["p99 tăng dù usage trung bình 40%"]
```

### Signal và PID 1
Dừng pod: Kubernetes gửi **SIGTERM** tới PID 1, chờ 30 giây rồi **SIGKILL**. `ENTRYPOINT` dạng shell làm `sh` là PID 1 và không chuyển tiếp signal.

- Dạng exec: `["java", "-jar", "app.jar"]`
- Hoặc `exec java $JAVA_OPTS -jar app.jar`
- Exit 143: chết vì SIGTERM; 137: SIGKILL
- Cần init thật: `tini`

### Ghi nhớ
- System call là trap; hại là gọi quá dày, nên buffer.
- Virtual thread là M:N trên vài carrier thread.
- Pool CPU-bound cỡ số core, pool I/O lớn hơn.
- JVM tính `availableProcessors()` từ quota cgroup.
### Điểm phỏng vấn
- System call có phải interrupt? → Không, là trap qua lệnh `syscall`.
- Load 40 trên 8 core, CPU rảnh? → Thường nghẽn đĩa: task `D` được đếm.
- Pod dùng 40% CPU vẫn chậm? → Throttle theo chu kỳ 100 ms, xem `cpu.stat`.
### Lỗi thường gặp
- Tăng `-Xmx` khi gặp `unable to create native thread`.
- `FileInputStream.read()` từng byte không buffer: mỗi byte một syscall.
- `ENTRYPOINT` dạng shell: Java không nhận SIGTERM, mất graceful shutdown.
::::

## 1. Hệ điều hành và kernel

**Ý chính:** kernel chạy với quyền cao nhất, là phần duy nhất chạm thẳng phần cứng; ứng dụng nhờ nó qua system call.

```mermaid
flowchart TB
  A[Ứng dụng: JVM, PostgreSQL, Nginx] -->|system call| K[Kernel]
  K --> C[CPU]
  K --> M[Bộ nhớ]
  K --> D[Đĩa, card mạng]
```

| Lý do cần lớp giữa | Ví dụ |
| --- | --- |
| **Trừu tượng hoá** | Ứng dụng gọi `read(fd, buf, n)`, driver lo từng loại phần cứng |
| **Bảo vệ** | Không ghi được vào bộ nhớ process khác; app lỗi chỉ chết một mình |
| **Chia sẻ** | Hàng trăm process dùng chung vài core |

::::deep[Hệ điều hành và bốn việc của kernel]
**Hệ điều hành** quản lý tài nguyên phần cứng (CPU, RAM, đĩa, card mạng) và cung cấp dịch vụ chung cho chương trình. Kernel luôn nằm trong bộ nhớ, làm bốn việc: quản lý process/thread, quản lý bộ nhớ, quản lý thiết bị, và cung cấp **system call**. Ứng dụng chạy quyền thấp; kernel chia thời gian CPU và bộ nhớ.
::::

## 2. User mode, kernel mode và system call

**Ý chính:** ở user mode CPU từ chối lệnh đặc quyền; đọc file hay gửi gói tin phải qua system call sang kernel mode rồi quay về.

Trên x86-64, kernel chạy ở ring 0 (**kernel mode**), ứng dụng ở ring 3 (**user mode**).

```mermaid
sequenceDiagram
  participant App as Ứng dụng
  participant Libc as glibc
  participant K as Kernel
  App->>Libc: read(fd, buf, 4096)
  Libc->>K: lệnh syscall, số hiệu trong thanh ghi
  Note over K: kiểm tra quyền rồi chạy read
  K-->>Libc: sysret, trả số byte
  Libc-->>App: kết quả hoặc errno
```

:::pitfall[System call không phải là "ngắt" phần cứng]{level=mid}
Chỉ Linux 32-bit cũ dùng `int 0x80` (ngắt mềm). Trên x86-64, glibc dùng lệnh `syscall`, nhảy thẳng vào kernel: đó là **trap**, khác **interrupt** do phần cứng gửi (gói tin tới, timer hết time slice).
:::

Mỗi system call ~100 ns đến vài µs; cái hại là gọi **quá nhiều lần**: `FileInputStream.read()` từng byte là mỗi byte một syscall, bọc `BufferedInputStream` (8 KB) giảm 8.000 lần. Xem bằng `strace -c -f -p <pid>` (làm chậm hẳn) hoặc `perf trace`.

::::deep[Kernel space, interrupt và chi phí syscall]
- Bộ nhớ cũng chia **kernel space** và **user space**. Trên Linux, vùng kernel được ánh xạ vào mọi process, nhưng các trang đó bị đánh dấu "chỉ kernel mode" trong bảng trang ([phần 2](/posts/bo-nho-ao-page-cache-va-jvm)).
- Hay gặp câu "gọi system call thì sinh ra interrupt". Trên x86-64 CPU không qua bảng ngắt. Trap là chuyển chế độ do chương trình yêu cầu. Cột `in` của `vmstat` là ngắt phần cứng, không phải số system call.
- Chi phí syscall còn cộng phần cache bị code kernel chiếm.
::::

::::deep[vDSO: đọc giờ mà không vào kernel]
:::til[`System.nanoTime()` thường không đi vào kernel]{level=senior}
`clock_gettime` được gọi rất dày nên Linux đặt nó trong **vDSO**: một trang code kernel ánh xạ vào mọi process, đọc giờ từ vùng nhớ chia sẻ mà không đổi sang kernel mode. Vì vậy `System.nanoTime()` trên Linux chỉ tốn khoảng 20 ns.

Ngoại lệ: trên một số máy ảo, clocksource không hỗ trợ vDSO và mỗi lần đọc giờ thành syscall thật. Code log hoặc metric đọc giờ dày đặc có thể chậm hẳn vì thế.
:::
::::

## 3. Thiết kế của Linux

**Ý chính:** Linux là kernel monolithic: scheduler, file system, network stack, driver đều chạy trong kernel mode, nên tối ưu I/O là giảm số lần qua lại user/kernel.

::::deep[Bốn đặc điểm thiết kế của Linux và so sánh monolithic, microkernel, hybrid]
- **Multitasking**: nhiều tác vụ luân phiên dùng CPU.
- **SMP**: mọi CPU ngang hàng, đều chạy được code kernel và code ứng dụng, dùng chung bộ nhớ.
- **ELF**: định dạng file thực thi và thư viện. Tên đúng là **Executable and Linkable Format** (hay bị ghi nhầm là "Executable File Link Format"). `file $(which java)` in ra `ELF 64-bit`.
- **Monolithic kernel**: scheduler, quản lý bộ nhớ, file system, network stack, driver đều chạy trong kernel mode.

:::tradeoff[Monolithic, microkernel và hybrid kernel]{level=mid}
- **Monolithic** (Linux): gọi giữa các phần chỉ là gọi hàm nên nhanh; một driver lỗi có thể làm sập cả máy. Loadable module (`modprobe`) cho nạp driver lúc chạy, nhưng module vẫn chạy trong kernel mode.
- **Microkernel** (QNX, seL4, MINIX): kernel tối thiểu, driver và file system chạy ở user space. Driver chết thì khởi động lại được; cái giá là nhiều lần IPC và chuyển chế độ, nên chậm hơn.
- **Hybrid** (Windows NT, macOS XNU): cấu trúc kiểu microkernel nhưng đưa nhiều dịch vụ về kernel mode để lấy hiệu năng.

Hệ quả cho backend: network stack và file system nằm trong kernel, nên tối ưu I/O là giảm số lần qua lại user/kernel (batching, zero-copy, epoll), chủ đề của [phần 3](/posts/io-model-epoll-va-file-descriptor).
:::
::::

## 4. Program, process và thread

**Ý chính:** process có bộ nhớ riêng, thread chạy bên trong và dùng chung bộ nhớ đó; platform thread Java là thread OS thật, nên số thread bị OS giới hạn, không phải heap.

**Program** là file thực thi trên đĩa; **process** là nó đang chạy; **thread** là luồng thực thi bên trong.

```mermaid
stateDiagram-v2
  [*] --> Created: fork
  Created --> Ready: admit
  Ready --> Running: scheduler chọn
  Running --> Ready: hết time slice
  Running --> Waiting: chờ I/O, lock, sleep
  Waiting --> Ready: được đánh thức
  Running --> Terminated: exit
  Terminated --> [*]
```

::::deep[PCB, trạng thái trong ps, fork và copy-on-write]
Kernel mô tả mỗi process bằng **PCB** (process control block), trên Linux là `task_struct`: PID, user ID, trạng thái, độ ưu tiên, con trỏ tới bảng trang, bảng file descriptor, giới hạn tài nguyên, và giá trị thanh ghi lúc bị dừng (gồm **program counter**, địa chỉ lệnh sắp chạy). Đọc được qua `/proc/<pid>/status`, `limits`, `fd/`.

Trạng thái trong `ps`/`top`:

- `R`: đang chạy hoặc chờ CPU.
- `S`: ngủ chờ sự kiện (socket, lock).
- `D`: chờ I/O không ngắt được (đĩa, NFS).
- `Z`: zombie (đã chết, cha chưa đọc exit code).
- `T`: bị dừng.

Linux tạo process bằng `fork()` (nhân bản process hiện tại) rồi `exec()` (thay bằng chương trình khác). Nhân bản bộ nhớ không đắt nhờ **copy-on-write**: cha và con dùng chung trang nhớ, chỉ trang nào bị ghi mới được sao chép. Redis dùng đúng cơ chế này để snapshot (`BGSAVE`), nên khi tải ghi cao, RAM thực tế lúc snapshot có thể tăng gần gấp đôi.
::::

| | Process | Thread |
|---|---|---|
| Không gian địa chỉ | riêng | chung (mỗi thread có thanh ghi, stack riêng) |
| Một bên lỗi | bên kia không sao | có thể chết cả process |
| Context switch | đổi bảng trang, mất TLB | không đổi bảng trang |

:::til[Với kernel Linux, thread cũng là một task]{level=mid}
Thread là `task_struct` tạo bằng `clone()` với `CLONE_VM | CLONE_FILES | ...`. `top -H -p <pid>` liệt kê từng thread; TID hệ 16 khớp `nid=0x...` trong `jstack`.
:::

Platform thread Java ánh xạ **1:1** với thread OS (`pthread_create` rồi `clone`): stack native mặc định 1 MB bộ nhớ ảo trên Linux x64 (`-Xss`), lập lịch do kernel (`setPriority` gần như vô tác dụng).

:::pitfall[`unable to create native thread` không phải lỗi thiếu heap]{level=mid}
`pthread_create` thất bại vì chạm `ulimit -u`, `pids.max` của cgroup, `kernel.threads-max`, hoặc hết bộ nhớ ảo cho stack; tăng `-Xmx` không giúp. Đếm bằng `ls /proc/<pid>/task | wc -l`, gom về vài pool có giới hạn hoặc dùng virtual thread.
:::

**Virtual thread** (Java 21) là **M:N**: nhiều virtual thread chạy trên vài carrier thread (mặc định bằng số CPU); khi chờ I/O, JVM cất stack lên heap, kernel không context switch ([ExecutorService, thread pool và virtual thread](/posts/executorservice-va-virtual-thread)).

::::deep[Thread chung gì, stack native và nguyên nhân tạo thread vô hạn]
- Process có không gian địa chỉ riêng, file đang mở riêng. JVM có vài chục thread ngay cả khi bạn chưa tạo cái nào (GC, JIT, Finalizer...).
- Thread trong cùng process dùng chung code, heap, file và socket; mỗi thread có thanh ghi, stack và thread-local riêng.
- Giao tiếp giữa process qua IPC (pipe, socket); giữa thread qua bộ nhớ chung, cần đồng bộ.
- TLB: bộ nhớ đệm của CPU lưu các bản dịch địa chỉ ảo sang địa chỉ thật.
- Linux không có cấu trúc riêng cho thread; lập lịch như nhau. `clone()` với cờ trên dùng chung bảng trang và bảng file descriptor. Mỗi thread có TID riêng trong `/proc/<pid>/task/`. Đó là cách tìm thread đang ăn CPU.
- Stack 1 MB chỉ phần dùng thật mới tốn RAM. Số thread bị giới hạn bởi OS chứ không bởi heap.
- Tăng `-Xmx` có khi còn tệ hơn vì heap lấn chỗ bộ nhớ native. `pids.max` là PID limit của pod.
- Gốc rễ gần như luôn là tạo thread không giới hạn: `new Thread()` mỗi request, `newCachedThreadPool()` gặp tải đột biến, mỗi client tự tạo pool riêng. Virtual thread dùng cho việc chờ I/O; JVM tháo virtual thread khỏi carrier khi chờ.
::::

## 5. Context switch và scheduler

**Ý chính:** một core chạy một thread tại một thời điểm; đổi thread tốn 1–5 µs trực tiếp, nhiều hơn vì cache nguội.

Context switch lưu thanh ghi và program counter của thread cũ vào `task_struct`, nạp thread mới; khác process thì đổi thêm bảng trang.

| Loại | Nghĩa | Nhiều là dấu hiệu |
| --- | --- | --- |
| **Voluntary** | Tự nhường vì chờ (I/O, lock, `park`) | Chờ I/O hoặc tranh lock |
| **Involuntary** | Hết time slice dù còn muốn chạy | Oversubscription hoặc bị CPU quota hãm |

```bash
vmstat 1                       # cs: context switch/giây của cả máy, r: số task chờ CPU
pidstat -w -t -p <pid> 1       # cswch/s và nvcswch/s cho từng thread
grep ctxt /proc/<pid>/status   # tổng tích luỹ của thread chính
```

::::deep[Scheduler của Linux: CFS, EEVDF, time slice và nice]
Từ 2007 đến Linux 6.5 là **CFS**: mỗi task có `vruntime` (thời gian đã chạy, có trọng số), task sẵn sàng nằm trong cây đỏ đen, luôn chọn task có `vruntime` nhỏ nhất. Từ **Linux 6.6** (2023) là **EEVDF**: vẫn chia công bằng nhưng thêm "hạn chót ảo" để task cần độ trễ thấp được chạy sớm.

Ý tưởng chung:

- Mỗi CPU có một **run queue** (hàng đợi task chờ CPU).
- **Time slice** cỡ vài ms và ngắn lại khi nhiều task chờ.
- **nice** từ -20 đến 19 đổi trọng số. Chạy job batch với `nice -n 10` để nhường service chính.
::::

**Load average** đếm task đang chạy hoặc chờ CPU, trên Linux tính cả task `D` (chờ đĩa). Load 40 trên máy 8 core mà CPU rảnh thường là nghẽn đĩa hoặc NFS: xem `wa` và `b` của `vmstat`, rồi `iostat -x 1`.

:::tradeoff[Tuần tự hay chia time slice trên ít core]{level=mid}
"Chạy A rồi B luôn nhanh hơn xen kẽ" chỉ đúng với việc thuần CPU: bài tập 2 (16 việc, 1 CPU) xen kẽ làm việc đầu xong sau ~450 ms thay vì ~50 ms, trung bình ~800 ms thay vì ~440 ms. Sai khi có chờ I/O và khi cần công bằng (request 2 giây chặn request 5 ms). Pool CPU-bound cỡ số core, pool chờ I/O lớn hơn, không chung pool.
:::

::::deep[Context switch gián tiếp, concurrency và parallelism]
- Chi phí gián tiếp lớn hơn vì cache L1/L2 còn đầy dữ liệu thread cũ; khác process còn mất một phần TLB.
- Oversubscription: nhiều thread cần CPU hơn số core.
- **Concurrency** là nhiều việc cùng tiến triển (có thể luân phiên trên một core); **parallelism** là nhiều việc chạy cùng lúc trên nhiều core.
- Với việc thuần CPU, đo bằng tổng thời gian và thời gian hoàn thành trung bình: chia nhỏ không bớt việc, chỉ thêm context switch và làm nguội cache; tổng gần bằng nhau.
- Scheduler của Linux chia CPU công bằng theo time slice vài ms.
::::

## 6. Process trong container: CPU quota, số CPU và signal

**Ý chính:** CPU limit là quota mỗi chu kỳ 100 ms nên container bị đóng băng được dù usage thấp; Java phải là PID 1 thì mới graceful shutdown.

`resources.limits.cpu: 1` thành `cpu.max = 100000 100000`: mỗi 100 ms, mọi thread cộng lại được 100 ms CPU. 8 thread trên 8 core tiêu hết quota sau 12,5 ms, rồi **cả container** đóng băng 87,5 ms.

:::pitfall[CPU throttling làm tăng p99 dù usage trung bình còn thấp]{level=senior}
Pod dùng 40% limit nhưng p99 thỉnh thoảng thêm 50–100 ms, vì usage là trung bình theo phút còn quota tính từng 100 ms. Xem `nr_throttled`, `throttled_usec` trong `/sys/fs/cgroup/cpu.stat` hoặc `container_cpu_cfs_throttled_periods_total`. Sửa: bớt thread song song, tăng limit, hoặc chỉ đặt request.
:::

JVM từ JDK 10 (và 8u191) tính `availableProcessors()` từ quota cgroup, quyết định số thread GC, `ForkJoinPool.commonPool()`, carrier, event loop Netty; ghi đè bằng `-XX:ActiveProcessorCount=N`.

Dừng pod: **SIGTERM** tới PID 1, chờ `terminationGracePeriodSeconds` (mặc định 30 giây), rồi **SIGKILL**; exit code 143 là SIGTERM, 137 là SIGKILL. `server.shutdown=graceful` cho Spring Boot chờ request đang chạy (tối đa `spring.lifecycle.timeout-per-shutdown-phase`).

:::pitfall[ENTRYPOINT dạng shell làm Java không nhận được SIGTERM]{level=mid}
`ENTRYPOINT java -jar app.jar` hoặc `["sh", "-c", "java ..."]`: PID 1 là `sh`, không chuyển tiếp signal, pod bị SIGKILL (137). Sửa: `["java", "-jar", "app.jar"]`, hoặc `exec java $JAVA_OPTS -jar app.jar`; cần init thật thì `tini` hoặc `docker run --init`.
:::

::::deep[Throttling, JVM trong container và shutdown chi tiết]
- Nhiều core vô ích khi quota đã hết. Một đợt GC song song hoặc JIT cùng loạt request có thể đốt hết quota trong vài ms. `cpu.stat` là của cgroup v2. Bài tập 2 bị throttle 13/24 chu kỳ. Không đặt limit cho service nhạy độ trễ.
- Chỉ CPU **limit** ảnh hưởng `availableProcessors()`; không đặt limit thì JVM thấy mọi core của node, không phải số core theo quota. Đóng gói image đúng (Dockerfile nhiều stage, `MaxRAMPercentage`, non-root, `ENTRYPOINT` dạng exec) ở [Docker cho Spring Boot](/posts/docker-cho-spring-boot).
- 137 cũng có thể là OOM killer. Graceful: Spring Boot ngừng nhận request mới, chờ request đang chạy xong rồi đóng các bean.
- OOM killer ở [phần 2](/posts/bo-nho-ao-page-cache-va-jvm). JVM bắt SIGTERM và chạy shutdown hook. SIGTERM, readiness và `preStop` ghép thành rolling update không rớt request ở [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Dạng shell: Java là process con, Spring không bao giờ graceful shutdown; sau grace period request đang xử lý bị cắt. `exec` để Java thay chỗ shell thành PID 1; init thật dọn zombie, chuyển signal.
::::

## Bài tập

Code chạy bằng JDK 21; số liệu của máy mình chỉ để thấy bậc độ lớn (cần số tin cậy thì dùng JMH).

### Bài 1: Chi phí tạo thread và đánh thức thread

**Đề.** Đo (a) thời gian tạo, start và join một platform thread so với virtual thread; (b) thời gian một lần "chuyền bóng" giữa hai platform thread (một thread ngủ, thread kia được đánh thức).

::::deep[Lời giải bài 1: code, số đo và giải thích]
```java
import java.util.concurrent.locks.LockSupport;

public class ThreadCost {
    static final int N = 10_000;
    static volatile int turn = 0;

    public static void main(String[] args) throws Exception {
        for (int r = 0; r < 3; r++)
            System.out.printf("platform %.1f us, virtual %.2f us, handoff %.2f us%n",
                    startJoin(Thread.ofPlatform()), startJoin(Thread.ofVirtual()), pingPong());
    }

    static double startJoin(Thread.Builder builder) throws InterruptedException {
        Thread[] ts = new Thread[N];
        long t0 = System.nanoTime();
        for (int i = 0; i < N; i++) ts[i] = builder.start(() -> {});
        for (Thread t : ts) t.join();
        return (System.nanoTime() - t0) / 1_000.0 / N;
    }

    static double pingPong() throws InterruptedException {
        int rounds = 100_000;
        Thread[] pair = new Thread[2];
        for (int id = 0; id < 2; id++) {
            int me = id;
            pair[id] = Thread.ofPlatform().unstarted(() -> {
                for (int i = 0; i < rounds; i++) {
                    while (turn != me) LockSupport.park();   // ngủ tới lượt mình
                    turn = 1 - me;
                    LockSupport.unpark(pair[1 - me]);        // đánh thức thread kia
                }
            });
        }
        turn = 0;
        long t0 = System.nanoTime();
        pair[0].start(); pair[1].start();
        pair[0].join(); pair[1].join();
        return (System.nanoTime() - t0) / 1_000.0 / (2.0 * rounds);
    }
}
```

| Môi trường | Platform thread | Virtual thread | Một lần chuyền |
|---|---|---|---|
| macOS, Apple M4, 10 core | 23–28 µs | 0,2–1,7 µs | 1,7–1,9 µs |
| Linux container `--cpus=1` | 20–124 µs | 0,8–2,8 µs | 0,9–3,2 µs |

**Giải thích.** Platform thread cần `clone()`, cấp stack native và `task_struct`, nên đắt hơn virtual thread (một object trên heap) 20–50 lần. Một lần chuyền 1–3 µs là giá của "ngủ, được đánh thức, được lập lịch lại". Bài học: đừng tạo platform thread cho mỗi request; dùng pool, hoặc virtual thread khi việc chủ yếu là chờ I/O.
::::

### Bài 2: Tuần tự hay xen kẽ trên một CPU

**Đề.** Kiểm chứng nguyên tắc "trên một core, tuần tự nhanh hơn xen kẽ": 16 việc CPU-bound giống nhau, chạy bằng pool 1 thread và pool 16 thread trong container giới hạn 1 CPU. Đo tổng thời gian, lúc việc đầu tiên xong, và thời gian hoàn thành trung bình.

::::deep[Lời giải bài 2: code, hai lần chạy và giải thích]
```java
import java.util.*;
import java.util.concurrent.*;

// docker run --rm --cpus=1 -v $PWD:/lab -w /lab eclipse-temurin:21-jdk java TimeSlicing.java
public class TimeSlicing {
    static long work() {
        long x = 0;
        for (int i = 0; i < 40_000_000; i++) x += (x ^ i) * 31 + 7;
        return x;
    }

    public static void main(String[] args) throws Exception {
        work(); work(); // làm nóng JIT
        for (int pool : new int[] {1, 16}) {
            ExecutorService ex = Executors.newFixedThreadPool(pool);
            long t0 = System.nanoTime();
            long[] done = new long[16];
            List<Future<?>> fs = new ArrayList<>();
            for (int i = 0; i < 16; i++) {
                int id = i;
                fs.add(ex.submit(() -> { work(); done[id] = System.nanoTime(); }));
            }
            for (Future<?> f : fs) f.get();
            var s = Arrays.stream(done).mapToDouble(d -> (d - t0) / 1e6).summaryStatistics();
            System.out.printf("pool=%2d total=%4.0f ms | first=%4.0f ms | avg=%4.0f ms%n",
                    pool, s.getMax(), s.getMin(), s.getAverage());
            ex.shutdown();
        }
    }
}
```

Hai lần chạy (`availableProcessors=1`):

```text
pool= 1 total= 818 ms | first=  54 ms | avg= 437 ms
pool=16 total= 847 ms | first= 448 ms | avg= 800 ms

pool= 1 total= 977 ms | first=  82 ms | avg= 546 ms
pool=16 total=1087 ms | first= 616 ms | avg=1021 ms
```

**Giải thích.** Tổng thời gian gần như bằng nhau (xen kẽ chậm hơn 3–10% vì context switch và cache nguội), nhưng thời gian hoàn thành trung bình tệ gần gấp đôi: 16 việc chia nhau một CPU nên việc nào cũng xong gần cuối.

Sau khi chạy, `cpu.stat` của container báo `nr_periods 24, nr_throttled 13, throttled_usec 1062903`: máy ảo có 2 vCPU, JIT, GC và thread làm việc chạy song song nên đốt quota rất nhanh.
::::

### Bài 3: Sửa Dockerfile để graceful shutdown hoạt động

**Đề.** Mỗi lần deploy Dockerfile dưới đây lên Kubernetes, khoảng 0,5% request lỗi 502 và log không có dòng "Commencing graceful shutdown". Vì sao, sửa thế nào?

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
ENTRYPOINT java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Lời giải bài 3: exec form và cấu hình graceful shutdown]
Dạng shell khiến `/bin/sh -c` là PID 1; SIGTERM không tới Java, Spring không graceful shutdown, pod bị SIGKILL sau 30 giây. Sửa thành `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]`.

Kèm theo:

- `server.shutdown: graceful`, `spring.lifecycle.timeout-per-shutdown-phase: 20s`, `terminationGracePeriodSeconds: 40`.
- `preStop` `sleep 5`, vì việc gỡ endpoint khỏi Service chạy song song với SIGTERM.

Kiểm chứng bằng `kubectl delete pod`: log có "Graceful shutdown complete", exit code 143 hoặc 0, không phải 137.
::::

## Ghi nhớ

- [ ] System call là trap; đọc từng byte không buffer là mỗi byte một syscall.
- [ ] Linux coi thread là task; platform thread 1:1, virtual thread M:N.
- [ ] `unable to create native thread` là giới hạn OS, không phải heap.
- [ ] Load average cao mà CPU rảnh: xem nghẽn đĩa.
- [ ] Quota 100 ms làm pod 40% limit vẫn bị throttle; JVM thấy CPU theo limit.
- [ ] `ENTRYPOINT` dạng exec để Java là PID 1 và nhận SIGTERM.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| kernel | /ˈkɜːnl/ | lõi hệ điều hành | "Only the kernel talks to the hardware directly." |
| system call | /ˈsɪstəm kɔːl/ | lời gọi nhờ kernel làm việc cần quyền cao | "Every unbuffered read is a system call." |
| kernel mode | /ˈkɜːnl məʊd/ | chế độ quyền cao của CPU | "A syscall switches the CPU into kernel mode." |
| trap | /træp/ | chuyển sang kernel có chủ đích | "A syscall is a trap, not a hardware interrupt." |
| context switch | /ˈkɒntekst swɪtʃ/ | chuyển CPU sang thread khác | "Too many runnable threads cause involuntary context switches." |
| run queue | /rʌn kjuː/ | hàng đợi task chờ CPU | "A long run queue means we're short on CPU." |
| oversubscription | /ˌəʊvəsəbˈskrɪpʃn/ | nhiều thread cần CPU hơn số core | "Oversubscription adds switches, not throughput." |
| load average | /ləʊd ˈævərɪdʒ/ | số task trung bình đang chạy hoặc chờ | "On Linux, load average also counts tasks blocked on disk." |
| copy-on-write | /ˈkɒpi ɒn raɪt/ | chỉ sao chép trang khi bị ghi | "Fork is cheap thanks to copy-on-write." |
| throttling | /ˈθrɒtlɪŋ/ | bị hãm vì hết quota | "The pod was throttled at forty percent average usage." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt êm, làm xong việc đang dở | "Graceful shutdown needs the JVM to receive SIGTERM." |
