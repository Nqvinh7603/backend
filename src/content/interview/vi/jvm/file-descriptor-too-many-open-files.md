---
title: "File descriptor là gì? Service báo \"Too many open files\" lúc 3 giờ sáng thì điều tra thế nào?"
level: mid
access: pro
order: 220
subtopic: os-under-jvm
tags: [file-descriptor, linux, troubleshooting]
posts: [io-model-epoll-va-file-descriptor]
related: [tomcat-threads-connections-limits, io-models-blocking-epoll-virtual-threads]
quiz:
  question: "Service báo \"Too many open files\", `ss` thấy hàng nghìn socket ở `CLOSE_WAIT`. Kết luận nào đúng?"
  options:
    - "Phía bên kia quên đóng kết nối; tăng `ulimit -n` là xong"
    - "Phía mình nhận FIN mà chưa `close()` socket: rò rỉ trong code"
    - "Kernel hết port ephemeral; mở rộng dải port là đủ để hết lỗi"
    - "Do GC chạy chậm; tăng heap để socket được thu nhanh hơn"
  answer: 1
  why: "`CLOSE_WAIT` nghĩa là đầu kia đã đóng còn ứng dụng mình chưa gọi `close()`, nên fd bị giữ mãi. Tăng `ulimit` chỉ giảm triệu chứng; sửa gốc bằng try-with-resources, đóng response."
---

## Trả lời ngắn

**File descriptor** (fd) là số nguyên kernel cấp để process trỏ tới **file, socket, pipe, epoll**. "Too many open files" (`EMFILE`) là process **chạm `ulimit -n`**; tải cao cũng có, nhưng phổ biến hơn là **rò rỉ: mở mà không đóng**.

```mermaid
flowchart TD
  A["Too many open files"] --> L["So số fd với limit<br/>/proc/pid/limits"]
  L --> T["lsof phân loại<br/>file, socket, pipe"]
  T -->|"socket"| S["ss: CLOSE_WAIT nhiều<br/>là quên đóng"]
  T -->|"file"| F["Tìm chỗ thiếu<br/>try-with-resources"]
  L --> M["Metric theo thời gian<br/>tăng đều là leak"]
```

**3 ý phải nói:**

1. **fd** = tay cầm tới file, socket, pipe, epoll; `EMFILE` = chạm **`ulimit -n`** (thường 1024, container thường 1.048.576).
2. **`lsof`** phân loại fd, **`ss`** xem trạng thái socket; **`CLOSE_WAIT`** nhiều là phía mình quên đóng.
3. **Tăng `ulimit`** chỉ giảm triệu chứng; sửa gốc bằng **đóng tài nguyên** (try-with-resources) và giới hạn kết nối.

## 1. Cái gì tốn fd?

- **Mỗi kết nối TCP**: cả phía nhận lẫn phía gọi ra.
- **Mỗi file đang mở**: log, file upload, `Files.lines`.
- **Mỗi JAR trên classpath**.
- **Pipe, epoll instance**.

## 2. Điều tra theo thứ tự nào?

1. **Giới hạn và mức dùng**: `cat /proc/<pid>/limits | grep "open files"`, `ls /proc/<pid>/fd | wc -l`.
2. **Phân loại fd**: `lsof -p <pid> | awk '{print $5}' | sort | uniq -c` để biết là file, `IPv4` socket hay pipe.
3. **Nếu là socket**: `ss -tanp | grep <pid>`.
   - Nhiều `CLOSE_WAIT`: phía mình không đóng kết nối (quên `close` response HTTP client, pool cấu hình sai).
   - Nhiều `ESTABLISHED` tới một host: pool không giới hạn, hoặc tạo client mới mỗi request.
4. **Nếu là file**: tìm chỗ mở không dùng try-with-resources (`Files.lines`, `Files.list`, `FileInputStream`).
5. **So với metric theo thời gian** (`process_files_open_files` của Micrometer): tăng đều là leak, nhảy theo traffic là thiếu giới hạn.

```java
try (Stream<String> lines = Files.lines(path)) {   // Files.lines giữ fd tới khi close
    return lines.filter(l -> l.startsWith("ERR")).count();
}
```

## 3. Vì sao hay nổ lúc 3 giờ sáng?

- **Batch job hoặc cron** mở nhiều file cùng lúc.
- **Downstream chậm** khiến kết nối dồn lại, không trả về pool kịp.

## 4. Server port 8080 có bị giới hạn 65.535 kết nối không?

Không. Kết nối TCP định danh bằng **bộ bốn** (src IP, src port, dst IP, dst port); server chỉ dùng một port, mỗi client khác nhau là một kết nối khác. Giới hạn thật là fd, RAM cho socket buffer và `somaxconn`.

Giới hạn 65.535 port nguồn áp dụng **phía client**, khi mở nhiều kết nối tới **cùng một đích** (service gọi cùng một DB/proxy).

## Câu hỏi nối tiếp

- **Tăng `ulimit` (`LimitNOFILE` trong systemd) có đủ không?** Không, chỉ giảm triệu chứng; phải tìm leak.
- **Phía client cạn port nguồn thì sao?** Theo dõi `TIME_WAIT`, dùng connection pool và keep-alive.
- **Dựa vào GC để đóng được không?** Không; đóng trong try-with-resources/`finally`, đừng dựa vào GC hay finalizer.
- **Bẫy:** "fd chỉ dành cho file." Socket và epoll cũng là fd, nên server nhiều kết nối là đối tượng chính.
