---
title: "File descriptor là gì? Service báo \"Too many open files\" lúc 3 giờ sáng thì điều tra thế nào?"
level: junior
access: pro
order: 220
subtopic: os-under-jvm
tags: [file-descriptor, linux, troubleshooting]
posts: [io-model-epoll-va-file-descriptor]
related: [tomcat-threads-connections-limits, io-models-blocking-epoll-virtual-threads]
---

## Trả lời ngắn

**File descriptor** (fd) là một số nguyên kernel trả cho process để trỏ tới tài nguyên đã mở: **file, socket, pipe, epoll instance**. "Too many open files" (`EMFILE`) nghĩa là process **chạm giới hạn `ulimit -n`** (thường mặc định 1024, container thường 1.048.576). Nguyên nhân là tải thật sự cao, hoặc phổ biến hơn là **rò rỉ: mở mà không đóng**.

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

## Tóm tắt

- fd = tay cầm tới file, socket, pipe, epoll.
- `EMFILE` = chạm `ulimit -n`; thường là leak.
- `lsof` phân loại, `ss` xem trạng thái socket; `CLOSE_WAIT` nhiều là mình quên đóng.
- Tăng `ulimit` chỉ giảm triệu chứng.

## Câu hỏi nối tiếp

- **Tăng `ulimit` (`LimitNOFILE` trong systemd) có đủ không?** Không, chỉ giảm triệu chứng; phải tìm leak.
- **Phía client cạn port nguồn thì sao?** Theo dõi `TIME_WAIT`, dùng connection pool và keep-alive.
- **Dựa vào GC để đóng được không?** Không; đóng trong try-with-resources/`finally`, đừng dựa vào GC hay finalizer.
- **Bẫy:** "fd chỉ dành cho file." Socket và epoll cũng là fd, nên server nhiều kết nối là đối tượng chính.
