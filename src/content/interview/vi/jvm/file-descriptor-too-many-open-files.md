---
title: "File descriptor là gì? Service báo \"Too many open files\" lúc 3 giờ sáng thì điều tra thế nào?"
level: junior
access: pro
order: 20
tags: [file-descriptor, linux, troubleshooting]
posts: [io-model-epoll-va-file-descriptor]
related: [tomcat-threads-connections-limits, io-models-blocking-epoll-virtual-threads]
---

## Trả lời ngắn

File descriptor (fd) là một số nguyên mà kernel trả cho process để tham chiếu tới tài nguyên đã mở: file, socket, pipe, epoll instance. Mỗi kết nối TCP, mỗi file đang đọc, mỗi JAR trên classpath đều tốn một fd. "Too many open files" (`EMFILE`) nghĩa là process đã chạm giới hạn `ulimit -n` (thường mặc định 1024, container thường 1.048.576), do tải thật sự cao hoặc phổ biến hơn là rò rỉ: mở mà không đóng.

## Giải thích sâu

### Điều tra theo thứ tự
1. Xem giới hạn và mức dùng: `cat /proc/<pid>/limits | grep "open files"`, `ls /proc/<pid>/fd | wc -l`.
2. Phân loại fd: `lsof -p <pid> | awk '{print $5}' | sort | uniq -c` để biết là file, `IPv4` socket hay pipe.
3. Nếu là socket: `ss -tanp | grep <pid>`; nhiều `CLOSE_WAIT` nghĩa là phía mình không đóng kết nối (quên `close` response HTTP client, pool cấu hình sai). Nhiều `ESTABLISHED` tới một host là pool không giới hạn hoặc tạo client mới mỗi request.
4. Nếu là file: tìm chỗ mở không dùng `try-with-resources` (`Files.lines`, `Files.list`, `FileInputStream`).
5. So sánh với metric theo thời gian (`process_files_open_files` của Micrometer): tăng đều là leak, nhảy theo traffic là thiếu giới hạn.

```java
try (Stream<String> lines = Files.lines(path)) {     // Files.lines giữ fd tới khi close
    return lines.filter(l -> l.startsWith("ERR")).count();
}
```

Lỗi lúc 3 giờ sáng thường do batch job hoặc cron mở nhiều file, hoặc downstream chậm khiến kết nối dồn lại.

### Có bị giới hạn 65.535 kết nối khi lắng nghe port 8080?
Không. Kết nối TCP được định danh bởi bộ bốn (src IP, src port, dst IP, dst port); server chỉ dùng một port, client khác nhau tạo kết nối khác nhau. Giới hạn thật là fd, RAM cho socket buffer và `somaxconn`. Giới hạn 65.535 port nguồn áp dụng phía **client** khi mở nhiều kết nối tới cùng một đích (ví dụ service gọi cùng một DB/proxy).

## Mẹo trả lời / Câu hỏi nối tiếp

- Tăng `ulimit` (`LimitNOFILE` trong systemd) chỉ là giảm triệu chứng, phải tìm leak.
- Ghi điểm: theo dõi `TIME_WAIT` phía client và dùng connection pool/keep-alive để tránh cạn port nguồn.
- Đóng resource trong `finally`/try-with-resources, đừng dựa vào GC hay finalizer.
- **Hiểu lầm thường gặp:** "fd chỉ dành cho file". Socket và epoll cũng là fd, nên server nhiều kết nối là đối tượng chính.
