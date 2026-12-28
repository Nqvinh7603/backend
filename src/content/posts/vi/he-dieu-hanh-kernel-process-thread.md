---
title: "Hệ điều hành cho backend: kernel, system call, process và thread"
description: "Pod chỉ dùng 40% CPU mà thỉnh thoảng vẫn chậm thêm 50 tới 100 ms, còn mỗi lần deploy lại rơi vài request. Cả hai đều do hệ điều hành làm đúng việc của nó. Bài này đi từ hai chuyện đó tới quota, thread, system call và SIGTERM."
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
CPU limit trong container được tính theo từng 100 ms, nên pod dùng trung bình thấp vẫn có lúc bị bắt đứng chờ. Thread của Java là thread của hệ điều hành, có giới hạn riêng nằm ngoài heap. Lúc deploy, chỉ process số 1 trong container nhận được tín hiệu tắt, nên hãy chắc rằng đó là Java.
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
Dừng pod: Kubernetes gửi **SIGTERM** tới PID 1, chờ 30 giây rồi **SIGKILL**. `ENTRYPOINT` dạng shell thường làm `sh` là PID 1, và `sh` không chuyển tiếp signal.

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
- Script khởi động thiếu `exec`: Java không nhận SIGTERM, mất graceful shutdown.
::::

Dashboard nói pod chỉ dùng 40% CPU được cấp. Vậy mà p99 thỉnh thoảng vọt thêm 50 tới 100 ms, không theo giờ nào cả. Đọc log không ra gì, đọc code cũng không ra gì, vì chỗ chậm nằm dưới cả hai.

Cùng tuần đó, mỗi lần deploy có khoảng 0,5% request lỗi 502. Hai chuyện nghe không liên quan, nhưng câu trả lời đều ở tầng hệ điều hành.

## Tám thread tiêu hết phần trong 12,5 ms

`limits.cpu: 1` nghe như "một core", thật ra nó là một phần chia theo thời gian. Cứ mỗi 100 ms, mọi thread trong container cộng lại được dùng 100 ms CPU. Node có 8 core, và có lúc 8 thread của bạn cùng tính toán thì sau 12,5 ms là hết phần. 87,5 ms còn lại cả container đứng yên, kể cả thread đang trả lời khách. Hiện tượng này gọi là throttling.

Dashboard lấy trung bình theo phút nên không thấy. Muốn thấy thì xem bộ đếm của kernel:

```bash
kubectl exec <pod> -- cat /sys/fs/cgroup/cpu.stat   # nr_throttled tăng đều là đang bị hãm
```

Với API cần phản hồi đều, mình thường chỉ đặt CPU request và bỏ limit. Request vẫn giữ phần cho bạn khi node đông, còn lúc rảnh thì được dùng thêm. Đổi lại, một pod chạy sai có thể lấn CPU của hàng xóm, nên node dùng chung với nhiều đội thì vẫn cần limit, chỉ là đặt rộng ra.

Bỏ limit thì nhớ một việc. JVM nhìn quota để đoán mình có mấy core, từ đó chọn số thread cho GC và `ForkJoinPool`. Không có quota, nó thấy cả node, và trên máy 64 core nó sẽ tạo rất nhiều thread. Đặt `-XX:ActiveProcessorCount` để nói rõ con số bạn muốn.

## Thread của Java nằm trong sổ của Linux

Ai quyết định thread nào được chạy? Kernel, phần lõi của hệ điều hành. Nó cho mỗi thread chạy vài mili giây rồi đổi sang thread khác. Mỗi platform thread của Java là một thread thật mà kernel phải xếp lịch, và `top -H -p <pid>` liệt kê được từng cái.

Mỗi lần đổi thread tốn vài micro giây, cộng thêm lúc cache của CPU còn nguội. Vì vậy việc thuần tính toán mà mở nhiều thread hơn số core thì chỉ tốn thêm công đổi qua đổi lại.

Việc chờ database hay chờ HTTP thì khác, thread nằm chờ chứ không dùng CPU. Virtual thread sinh ra cho chỗ này: hàng nghìn cái chạy chung trên vài thread thật, cái nào đang chờ thì nhường chỗ.

Một lỗi hay bị chữa nhầm là `OutOfMemoryError: unable to create native thread`. Thấy chữ OutOfMemory, nhiều người tăng `-Xmx`, và nó càng hỏng nhanh. Stack của thread nằm ngoài heap, nên heap to ra thì chỗ cho thread càng ít. Đếm bằng `ls /proc/<pid>/task | wc -l`, so với `ulimit -u` và `pids.max` của container, rồi đi tìm chỗ nào tạo thread mà không có giới hạn.

Kernel còn đứng giữa bạn và phần cứng. Code của bạn không được tự chạm vào đĩa hay card mạng. Nó phải nhờ kernel, mỗi lần nhờ là một system call, tốn từ khoảng 100 nano giây tới vài micro giây. Một lần thì không đáng gì. Đọc file từng byte không qua buffer thì mỗi byte một lần nhờ, và file 20 MB mất tới vài giây. Chuyện đó có ở [phần 3](https://steelreed.com/posts/io-model-epoll-va-file-descriptor/).

## Lúc deploy, ai nhận được tín hiệu tắt

Khi thay pod, Kubernetes gửi SIGTERM cho process số 1 trong container, chờ 30 giây, chưa tắt thì giết bằng SIGKILL. Spring Boot nhận SIGTERM thì làm nốt request đang dở rồi mới tắt, từ bản 3.4 đây là mặc định. Vậy chỉ còn một điều kiện: process số 1 phải là Java.

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar /app/app.jar
# exec: Java thay chỗ shell thành PID 1, nhận SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

Chữ `exec` làm nên khác biệt: Java thế chỗ cái shell, không nằm bên dưới nó. Cách kiểm nhanh là chạy `cat /proc/1/cmdline` trong pod, và nhìn exit code. 143 là Java tự tắt sau SIGTERM, 137 là bị SIGKILL.

## Bài tập

### Bài 1: Duyệt Dockerfile

AI viết hai file này và ghi "đã dùng dạng exec, tắt êm được". Mỗi lần deploy, khoảng 0,5% request lỗi 502, log không có dòng "Commencing graceful shutdown". Vì sao, và sửa thế nào?

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar start.sh /app/
ENTRYPOINT ["/app/start.sh"]
```

```bash
#!/bin/sh
java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Lời giải Bài 1]
Dockerfile đúng là dạng exec, nhưng thứ được chạy là script. Process số 1 là `sh`, Java là con của nó. SIGTERM tới `sh`, `sh` không chuyển đi, 30 giây sau cả pod bị SIGKILL và exit code là 137.

Sửa một chữ: `exec java $JAVA_OPTS -jar /app/app.jar`.

Vẫn có thể còn vài lỗi 502, vì Kubernetes gỡ pod khỏi Service song song với lúc gửi SIGTERM. Thêm `preStop` ngủ 5 giây, và đặt `terminationGracePeriodSeconds` lớn hơn tổng thời gian ngủ cộng thời gian tắt, ví dụ 40 giây. Chi tiết ở [bài graceful shutdown](https://steelreed.com/posts/graceful-shutdown-spring-boot-khong-rot-request/).

`ENTRYPOINT java $JAVA_OPTS -jar app.jar` không ngoặc vuông cũng đáng nghi. Có bản shell tự nhường chỗ cho Java, có bản không, nên đừng dựa vào nó.
::::

### Bài 2: Load 40 mà CPU rảnh

Máy 8 core, load average 40. `top` báo CPU user 12%. `vmstat 1` có cột `b` là 30 và `wa` là 70. API p99 từ 200 ms lên 4 giây. Đồng nghiệp đề nghị thêm 8 core. Bạn nghĩ sao, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Thêm core không giúp được. Load average trên Linux đếm cả thread đang chờ đĩa. `b` là 30 và `wa` là 70 nói rằng CPU rảnh, mọi người đang xếp hàng ở đĩa.

Trong 15 phút đầu, chạy `iostat -x 1` xem đĩa nào có `await` cao, rồi `pidstat -d 1` xem process nào đang ghi nhiều. Thường là log dồn dập, một bản backup, hoặc ổ mạng bị treo. Tạm dừng nó.

Sau đó tách log khỏi đĩa dữ liệu, giảm mức log, dời backup ra ngoài giờ cao điểm. Đặt cảnh báo theo `await` của đĩa, vì load average không cho biết nghẽn ở đâu.
::::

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
