---
title: "Hệ điều hành cho backend: kernel, system call, process và thread"
description: "Kernel và system call, user mode và kernel mode, process, thread và PCB, context switch, scheduler của Linux, và cách chúng hiện ra trong JVM và container: thread 1:1, virtual thread, CPU quota, PID 1 và SIGTERM."
date: 2026-11-18
area: concurrency
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kernel, system-call, process, context-switch, linux-scheduler, cgroups]
---

> Cụm bài **Hệ điều hành cho backend**: **1. Kernel, process và thread** · [2. Bộ nhớ ảo và page cache](/posts/bo-nho-ao-page-cache-va-jvm) · [3. I/O model và epoll](/posts/io-model-epoll-va-file-descriptor)

:::summary
```mermaid
flowchart TB
  A["Ứng dụng: JVM, PostgreSQL, Nginx"] -->|"system call"| K["Kernel"]
  K --> C["CPU: scheduler chia time slice"]
  K --> M["Bộ nhớ"]
  K --> D["Đĩa, card mạng"]
```

- **System call** là một trap sang kernel mode, ~100 ns đến vài µs; cái hại là gọi quá dày.
- Với Linux, thread chỉ là một task dùng chung bảng trang; platform thread Java là 1:1, virtual thread là M:N.
- Load average trên Linux đếm cả task chờ đĩa, nên load cao chưa chắc là thiếu CPU.
- CPU limit là quota theo chu kỳ 100 ms: usage trung bình thấp vẫn bị **throttle**, tăng p99.
- `ENTRYPOINT` dạng shell khiến `sh` là PID 1, Java không nhận SIGTERM.

**Đọc tiếp nếu:** bạn từng gặp load 40 mà CPU rảnh, `unable to create native thread` dù heap còn trống, hay request bị cắt mỗi lần deploy.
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

## 1. Vấn đề

Pod dùng **40%** CPU limit nhưng p99 thỉnh thoảng thêm 50–100 ms. Cùng tuần, mỗi lần deploy có 0,5% request lỗi 502 và log không có dòng "Commencing graceful shutdown".

## 2. Ý chính

**Kernel** là phần duy nhất chạm thẳng phần cứng. Ứng dụng ở **user mode** đọc file hay gửi gói tin phải qua system call. Đọc file từng byte không buffer là mỗi byte một syscall.

**Process** có bộ nhớ riêng; **thread** chạy bên trong, dùng chung bộ nhớ. Với Linux, thread là một `task_struct` dùng chung bảng trang. `top -H -p <pid>` liệt kê từng thread.

| Hiện tượng | Gốc rễ | Xem bằng |
| --- | --- | --- |
| Load 40 trên 8 core, CPU rảnh | load tính cả task chờ đĩa (`D`) | `vmstat 1` cột `wa`, `b`; `iostat -x 1` |
| `unable to create native thread` | chạm `ulimit -u`, `pids.max`, hết bộ nhớ ảo cho stack | `ls /proc/<pid>/task \| wc -l` |
| p99 tăng dù usage thấp | hết quota trong chu kỳ 100 ms | `nr_throttled` trong `cpu.stat` |
| Request bị cắt khi deploy | Java không phải PID 1, không nhận SIGTERM | exit code 137 thay vì 143 |

### 2.1 Vì sao container bị throttle?

`limits.cpu: 1` nghĩa là mỗi 100 ms, mọi thread cộng lại được 100 ms CPU. 8 thread trên 8 core tiêu hết quota sau 12,5 ms, rồi **cả container** đóng băng 87,5 ms. Usage là trung bình theo phút, quota tính từng 100 ms.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| CPU limit | cần chặn hàng xóm ồn trên node | service nhạy độ trễ, nhiều thread song song |
| Chỉ CPU request | service API cần p99 ổn định | node chật, cần cô lập cứng |
| Virtual thread | việc chờ I/O | việc thuần CPU |

JVM tính `availableProcessors()` từ quota (số thread GC, `ForkJoinPool`); ghi đè bằng `-XX:ActiveProcessorCount`.

## 3. Trong thực tế

Dockerfile dạng exec: Java là PID 1.

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
# exec: Java thay chỗ shell thành PID 1, nhận SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

Dừng pod: SIGTERM tới PID 1, chờ `terminationGracePeriodSeconds` (mặc định 30 s), rồi SIGKILL. Exit 143 là SIGTERM, 137 là SIGKILL. Spring Boot dưới 3.4 cần `server.shutdown=graceful`, từ 3.4 là mặc định. Đếm syscall của một process: `strace -c -f -p <pid>` (làm chậm hẳn, chỉ dùng ngắn).

::::deep[Context switch, scheduler và tuần tự hay xen kẽ]
- **Context switch** lưu thanh ghi của thread cũ, nạp thread mới: trực tiếp 1–5 µs, gián tiếp lớn hơn vì cache và TLB nguội. Khác process thì đổi thêm bảng trang.
- **Voluntary** (tự nhường vì chờ I/O, lock) nhiều là dấu hiệu chờ; **involuntary** (hết time slice) nhiều là quá nhiều thread so với core hoặc bị quota hãm.
- Scheduler Linux từ 6.6 là **EEVDF** (trước đó CFS): chia công bằng theo time slice vài ms, thêm hạn chót ảo cho task cần độ trễ thấp.
- Việc thuần CPU trên 1 core, 16 việc mỗi việc 50 ms: chạy lần lượt thì việc đầu xong ở 50 ms, trung bình ~425 ms; chạy xen kẽ từng lát nhỏ thì việc nào cũng xong gần mốc 800 ms. Nhưng có chờ I/O hay cần công bằng thì xen kẽ thắng. Không để việc CPU-bound và việc chờ I/O chung pool.
- `System.nanoTime()` thường không vào kernel nhờ **vDSO** (~20 ns), trừ một số máy ảo có clocksource không hỗ trợ.
::::

## 4. Làm việc với AI

**Giao cho AI:** Dockerfile, manifest Kubernetes, tóm tắt `vmstat` và thread dump.

**Tự kiểm trong code AI viết:**

- [ ] `ENTRYPOINT` dạng exec hoặc có `exec`; Java là PID 1.
- [ ] Graceful shutdown bật (mặc định từ Spring Boot 3.4) và grace period lớn hơn thời gian shutdown.
- [ ] Service nhạy độ trễ không đặt CPU limit chặt, hoặc đã xem `nr_throttled`.
- [ ] Số thread có giới hạn; không tạo thread mới cho mỗi request.

## 5. Bài tập

### Bài 1: Duyệt Dockerfile

AI viết Dockerfile dưới, mô tả "chuẩn, có `JAVA_OPTS`". Mỗi lần deploy, ~0,5% request lỗi 502, log không có "Commencing graceful shutdown". Vì sao, sửa thế nào?

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
ENTRYPOINT java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Lời giải Bài 1]
Dạng shell khiến `/bin/sh -c` là PID 1; `sh` không chuyển SIGTERM cho Java, Spring không graceful shutdown, pod bị SIGKILL sau 30 giây (exit 137).

Sửa: `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]`. Kèm `server.shutdown: graceful`, `spring.lifecycle.timeout-per-shutdown-phase: 20s`, `terminationGracePeriodSeconds: 40`, và `preStop` `sleep 5` vì việc gỡ endpoint khỏi Service chạy song song với SIGTERM.
::::

### Bài 2: Đọc sự cố load cao

Máy 8 core, load average 40, `top` cho CPU user 12%, `vmstat 1` có cột `b` = 30, `wa` = 70. API p99 từ 200 ms lên 4 s. Đồng nghiệp đề xuất thêm 8 core. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** load trên Linux đếm cả task chờ đĩa (`D`). `b` = 30 và `wa` = 70 nghĩa là nghẽn I/O, không phải thiếu CPU; thêm core không giúp.
- **15 phút:** `iostat -x 1` tìm đĩa có `%util` ~100% và `await` cao; `iotop` hoặc `pidstat -d 1` tìm process ghi nhiều (thường là log dồn dập, backup, NFS treo). Tạm dừng job đó.
- **Sửa gốc:** log ghi bất đồng bộ hoặc giảm mức log, tách đĩa dữ liệu khỏi đĩa log, đặt lịch backup ngoài giờ cao điểm; alert theo `await` của đĩa.
::::

## Tóm tắt

- System call là trap; gọi quá dày mới hại.
- Thread Linux là task; platform thread 1:1, virtual thread M:N.
- `unable to create native thread` là giới hạn OS, không phải heap.
- Load cao mà CPU rảnh: xem nghẽn đĩa.
- CPU quota tính từng 100 ms; Java phải là PID 1 để nhận SIGTERM.

Đọc thêm: [Phần 2: Bộ nhớ ảo và page cache](/posts/bo-nho-ao-page-cache-va-jvm).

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
