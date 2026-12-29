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
### Vai trò của kernel trong hệ điều hành
Kernel là lõi hệ điều hành, chạy ở quyền cao nhất. Ứng dụng muốn dùng phần cứng thì gọi kernel qua system call.

- App chỉ gọi `read(fd, buf, n)`, driver điều khiển thiết bị
- Một app bị lỗi không làm hỏng app khác
- Hàng trăm process chia nhau vài core
- Kernel Linux gồm cả scheduler, network và driver (monolithic)

### System call và kernel mode
Ứng dụng chạy ở user mode nên CPU không cho nó dùng lệnh đặc quyền. System call là một **trap**, tức là chủ động chuyển sang kernel mode, mỗi lần tốn khoảng 100 ns tới vài µs.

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

### Process và thread trong Linux
Mỗi process có bộ nhớ riêng, các thread bên trong dùng chung bộ nhớ đó. Linux quản lý cả hai bằng `task_struct`, và mỗi platform thread của Java là một thread của hệ điều hành.

| | Process | Thread |
| --- | --- | --- |
| Không gian địa chỉ | Riêng | Chung |
| Khi một bên crash | Process khác vẫn chạy | Có thể dừng cả process |
| Context switch | Đổi bảng trang, mất TLB | Không đổi bảng trang |

### Context switch và load average
Mỗi lần đổi thread tốn vài µs và thời gian nạp lại cache. **Load average** trên Linux đếm cả task chờ đĩa (trạng thái `D`), nên load cao chưa chắc là thiếu CPU.

```bash
vmstat 1                  # cs: switch/giây, r: chờ CPU
pidstat -w -t -p <pid> 1  # voluntary và involuntary
top -H -p <pid>           # %CPU từng thread Java
```

### CPU quota và throttling trong container
Với `limits.cpu: 1`, cả container được dùng 100 ms CPU trong mỗi chu kỳ 100 ms. Nhiều thread chạy cùng lúc dùng hết sớm thì container bị **throttling** tới chu kỳ sau.

```mermaid
flowchart TD
  A["limits.cpu: 1 → cpu.max 100000 100000"] --> B["8 thread chạy song song"]
  B --> C["Hết 100 ms quota sau 12,5 ms"]
  C --> D["Đóng băng tới chu kỳ sau"]
  D --> E["p99 tăng dù usage trung bình 40%"]
```

### SIGTERM và PID 1 trong container
Khi dừng pod, Kubernetes gửi SIGTERM tới **PID 1**, chờ 30 giây rồi gửi SIGKILL. `ENTRYPOINT` dạng shell thường làm `sh` thành PID 1, và `sh` không chuyển tiếp signal cho Java.

- Viết dạng exec `["java", "-jar", "app.jar"]`
- Trong script thì viết `exec java $JAVA_OPTS -jar app.jar`
- Exit code 143 là tắt sau SIGTERM, 137 là bị SIGKILL
- Container cần tiến trình init thì dùng `tini`

### Ghi nhớ
- Đọc file qua buffer để giảm số system call.
- Nhiều virtual thread chạy chung trên vài carrier thread.
- Pool tính toán bằng số core, pool chờ I/O lớn hơn.
- JVM tính `availableProcessors()` từ quota của cgroup.
### Điểm phỏng vấn
- System call có phải ngắt phần cứng không? → Không, nó là trap do lệnh `syscall` tạo ra.
- Vì sao load 40 trên 8 core mà CPU rảnh? → Thường do nghẽn đĩa, vì Linux đếm cả task `D`.
- Vì sao pod dùng 40% CPU vẫn chậm? → Có thể bị throttling, xem `cpu.stat`.
### Lỗi thường gặp
- Tăng `-Xmx` khi gặp `unable to create native thread`.
- Gọi `FileInputStream.read()` từng byte, mỗi byte tốn một system call.
- Script khởi động thiếu `exec` nên Java không nhận được SIGTERM.
::::

Dashboard nói pod chỉ dùng 40% CPU được cấp. Vậy mà p99 thỉnh thoảng vọt thêm 50 tới 100 ms, không theo giờ nào cả. Log và code đều không cho thấy nguyên nhân, vì chỗ chậm nằm ở hệ điều hành.

Cùng tuần đó, mỗi lần deploy có khoảng 0,5% request lỗi 502. Hai lỗi này nghe không liên quan, nhưng muốn sửa thì đều phải hiểu hệ điều hành đang làm gì.

## CPU limit gây throttling dù pod chỉ dùng 40% CPU

`limits.cpu: 1` nghe như "một core", nhưng kernel tính nó theo thời gian chạy. Cứ mỗi 100 ms, mọi thread trong container cộng lại được dùng 100 ms CPU. Node có 8 core, và có lúc 8 thread của bạn cùng tính toán thì sau 12,5 ms là hết quota. 87,5 ms còn lại cả container đứng yên, kể cả thread đang trả lời khách. Hiện tượng này gọi là throttling.

Dashboard lấy trung bình theo phút nên không thấy. Muốn thấy thì xem bộ đếm của kernel:

```bash
kubectl exec <pod> -- cat /sys/fs/cgroup/cpu.stat   # nr_throttled tăng đều là đang bị hãm
```

Với API cần phản hồi đều, mình thường chỉ đặt CPU request và bỏ limit. Request vẫn đảm bảo phần CPU của bạn khi node bận, còn lúc node rảnh thì pod được dùng thêm. Đổi lại, một pod chạy sai có thể lấn CPU của các pod cùng node, nên node dùng chung với nhiều đội thì vẫn cần limit, chỉ là đặt rộng ra.

Bỏ limit thì nhớ một việc. JVM nhìn quota để đoán mình có mấy core, từ đó chọn số thread cho GC và `ForkJoinPool`. Không có quota, nó thấy cả node, và trên máy 64 core nó sẽ tạo rất nhiều thread. Đặt `-XX:ActiveProcessorCount` để nói rõ con số bạn muốn.

## Platform thread của Java do kernel Linux xếp lịch

Kernel, phần lõi của hệ điều hành, quyết định thread nào được chạy. Nó cho mỗi thread chạy vài mili giây rồi đổi sang thread khác. Mỗi platform thread của Java là một thread thật mà kernel phải xếp lịch, và `top -H -p <pid>` liệt kê được từng cái.

Mỗi lần đổi thread tốn vài micro giây, cộng thêm thời gian nạp lại dữ liệu vào cache của CPU. Vì vậy với việc thuần tính toán, mở nhiều thread hơn số core chỉ tốn thêm thời gian chuyển thread.

Việc chờ database hay chờ HTTP thì khác, thread nằm chờ chứ không dùng CPU. Virtual thread sinh ra cho chỗ này: hàng nghìn cái chạy chung trên vài thread thật, cái nào đang chờ thì nhường chỗ.

Một lỗi hay bị sửa sai cách là `OutOfMemoryError: unable to create native thread`. Thấy chữ OutOfMemory, nhiều người tăng `-Xmx`, và lỗi càng tới sớm hơn. Stack của thread nằm ngoài heap, nên heap to ra thì chỗ cho thread càng ít. Đếm bằng `ls /proc/<pid>/task | wc -l`, so với `ulimit -u` và `pids.max` của container, rồi đi tìm chỗ nào tạo thread mà không có giới hạn.

Kernel còn quản lý việc truy cập phần cứng. Code của bạn không được tự đọc đĩa hay gửi dữ liệu qua card mạng. Nó phải gọi kernel làm giúp, mỗi lần gọi là một system call, tốn từ khoảng 100 nano giây tới vài micro giây. Một lần thì không đáng kể. Đọc file từng byte không qua buffer thì mỗi byte tốn một system call, và file 20 MB mất tới vài giây. Phần này được giải thích kỹ ở [phần 3](https://steelreed.com/posts/io-model-epoll-va-file-descriptor/).

## Java phải là PID 1 để nhận SIGTERM khi deploy

Khi thay pod, Kubernetes gửi SIGTERM cho process số 1 (PID 1) trong container, chờ 30 giây, chưa tắt thì giết bằng SIGKILL. Spring Boot nhận SIGTERM thì làm nốt request đang dở rồi mới tắt, từ bản 3.4 đây là mặc định. Vậy chỉ còn một điều kiện: process số 1 phải là Java.

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar /app/app.jar
# exec: Java thay chỗ shell thành PID 1, nhận SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

Nhờ có `exec`, Java thay thế process của shell và giữ luôn PID 1. Thiếu `exec` thì Java thường chỉ là process con của shell. Cách kiểm nhanh là chạy `cat /proc/1/cmdline` trong pod, và nhìn exit code. 143 là Java tự tắt sau SIGTERM, 137 là bị SIGKILL.

## Bài tập

### Bài 1: Tìm lỗi tắt pod trong Dockerfile và start.sh

AI viết hai file này và ghi "đã dùng dạng exec, có graceful shutdown". Mỗi lần deploy, khoảng 0,5% request lỗi 502, log không có dòng "Commencing graceful shutdown". Vì sao, và sửa thế nào?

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

`ENTRYPOINT java $JAVA_OPTS -jar app.jar` không ngoặc vuông cũng đáng nghi. Có bản shell tự `exec` lệnh Java, có bản không, nên đừng dựa vào nó.
::::

### Bài 2: Load average 40 nhưng CPU rảnh

Máy 8 core, load average 40. `top` báo CPU user 12%. `vmstat 1` có cột `b` là 30 và `wa` là 70. API p99 từ 200 ms lên 4 giây. Đồng nghiệp đề nghị thêm 8 core. Bạn nghĩ sao, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Thêm core không giúp được. Load average trên Linux đếm cả thread đang chờ đĩa. `b` là 30 và `wa` là 70 cho thấy CPU rảnh, còn các thread đang xếp hàng chờ đĩa.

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
| throttling | /ˈθrɒtlɪŋ/ | bị tạm dừng vì hết quota CPU | "The pod was throttled at forty percent average usage." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | làm xong việc đang dở rồi mới tắt | "Graceful shutdown needs the JVM to receive SIGTERM." |
