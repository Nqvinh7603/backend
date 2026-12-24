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

**File descriptor** (fd) là số kernel cấp để process cầm **file, socket**. "Too many open files" là chạm giới hạn **`ulimit -n`**, thường do **mở mà không đóng**.

```mermaid
flowchart TD
  A["Too many open files"] --> L["So số fd với limit<br/>/proc/pid/limits"]
  L --> T["lsof phân loại<br/>file, socket, pipe"]
  T -->|"socket"| S["ss: CLOSE_WAIT nhiều<br/>là quên đóng"]
  T -->|"file"| F["Tìm chỗ thiếu<br/>try-with-resources"]
  L --> M["Metric theo thời gian<br/>tăng đều là leak"]
```



**3 ý phải nói:**

1. fd là tay cầm tới file và socket.
2. Nhiều `CLOSE_WAIT`: mình quên đóng.
3. Tăng `ulimit` chỉ che triệu chứng.

## 1. Cái gì tốn fd?

Giống thẻ gửi xe: mỗi lần mở file hay kết nối là nhận một thẻ, không trả thì bãi hết thẻ.

- Mỗi kết nối TCP, cả vào lẫn ra.
- Mỗi file đang mở: log, file upload, `Files.lines`.
- Mỗi JAR trên classpath.

## 2. Điều tra theo thứ tự nào?

1. **Giới hạn và mức dùng**: `ls /proc/<pid>/fd | wc -l`, so với `/proc/<pid>/limits`.
2. **Loại fd**: `lsof -p <pid>` xem là file hay socket.
3. **Socket**: `ss -tanp`; nhiều `CLOSE_WAIT` là phía kia đã đóng mà app mình chưa `close()`.
4. **File**: tìm chỗ mở không dùng try-with-resources.

```java
try (Stream<String> lines = Files.lines(path)) {  // giữ fd tới khi close
  return lines.filter(l -> l.startsWith("ERR")).count();
}
```

## 3. Server port 8080 có bị giới hạn 65.535 kết nối không?

Không. Kết nối được nhận diện bằng 4 thứ (IP và port hai đầu), nên một port server nhận được rất nhiều client. Giới hạn 65.535 port áp dụng **phía client** khi gọi nhiều kết nối tới cùng một đích.

## Câu hỏi nối tiếp

- **Vì sao hay nổ lúc 3 giờ sáng?** Batch job mở nhiều file cùng lúc, hoặc service phía sau chậm làm kết nối dồn lại.
- **Dựa vào GC để đóng file được không?** Không; đóng trong try-with-resources.
- **Bẫy:** "fd chỉ dành cho file." Socket cũng là fd, nên server nhiều kết nối là đối tượng chính.
