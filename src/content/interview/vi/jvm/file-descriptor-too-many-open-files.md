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
  wrong:
    - "`CLOSE_WAIT` nghĩa là bên kia đã đóng rồi, phía mình mới là bên chưa đóng. Tăng `ulimit -n` chỉ hoãn lỗi."
    - "Hết port ephemeral báo lỗi khác khi mở kết nối ra ngoài, và không để lại socket `CLOSE_WAIT`."
    - "Socket phải được `close()` trong code, không thể trông vào GC; heap lớn hơn còn làm GC chạy thưa hơn."
---

## Trả lời ngắn

File descriptor (fd) là số kernel cấp cho mỗi file hay socket mà process đang mở. "Too many open files" là đã chạm `ulimit -n`, thường vì mở mà không đóng.

```mermaid
flowchart TD
  A["Too many open files"] --> L["So số fd với limit<br/>/proc/pid/limits"]
  L --> T["lsof phân loại<br/>file, socket, pipe"]
  T -->|"socket"| S["ss: CLOSE_WAIT nhiều<br/>là quên đóng"]
  T -->|"file"| F["Tìm chỗ thiếu<br/>try-with-resources"]
  L --> M["Metric theo thời gian<br/>tăng đều là leak"]
```



**3 ý phải nói:**

1. fd đại diện cho file, socket đang mở.
2. Nhiều `CLOSE_WAIT`: mình quên đóng.
3. Tăng `ulimit` chỉ che triệu chứng.

## 1. Những gì chiếm file descriptor

`java.io.IOException: Too many open files` hiện trong log, và từ phút đó service không nhận thêm được kết nối nào. Process đã dùng hết số fd được cấp, thường cho:

- Mỗi kết nối TCP, cả vào lẫn ra.
- Mỗi file đang mở: log, file upload, `Files.lines`.
- Mỗi file JAR mà JVM đã mở.

## 2. Các bước tìm rò rỉ file descriptor

1. Đếm bằng `ls /proc/<pid>/fd | wc -l`, so với giới hạn trong `/proc/<pid>/limits`.
2. Chạy `lsof -p <pid>` xem phần lớn là file hay socket.
3. Nếu là socket, chạy `ss -tanp`. Nhiều `CLOSE_WAIT` nghĩa là phía kia đã đóng mà app mình chưa gọi `close()`.
4. Nếu là file, tìm chỗ thiếu try-with-resources, hay gặp nhất với `Files.lines`:

```java
try (Stream<String> lines = Files.lines(path)) {  // giữ fd tới khi close
  return lines.filter(l -> l.startsWith("ERR")).count();
}
```

Biểu đồ số fd tăng đều cả ngày là rò rỉ. Chỉ tăng lúc lưu lượng cao rồi giảm lại thì mới nên nâng `ulimit`.

## 3. Giới hạn 65.535 port khi gọi ra

Kernel phân biệt kết nối bằng IP và port của cả hai đầu, nên cùng port 8080 vẫn chứa được rất nhiều client. Con số 65.535 chỉ chặn bạn ở chiều gọi ra: một IP mở quá nhiều kết nối tới cùng một đích thì hết port nguồn.

## Câu hỏi nối tiếp

- **Vì sao hay lỗi lúc 3 giờ sáng?** Batch job mở nhiều file cùng lúc, hoặc service phía sau chậm làm kết nối dồn lại.
- **Dựa vào GC để đóng file được không?** Không, chẳng biết lúc nào GC mới chạy.
- **Bẫy:** Thấy chữ "files" rồi chỉ đi tìm file thì dễ lạc hướng. Socket cũng tốn fd, và ở server đông khách thì thường chiếm phần lớn.
