---
title: "Phân biệt blocking, non-blocking, multiplexing và async I/O? Vì sao epoll scale tốt hơn select?"
level: mid
access: pro
order: 230
subtopic: os-under-jvm
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits, java-virtual-threads]
quiz:
  question: "Một server có 10.000 kết nối, mỗi lúc chỉ vài cái có dữ liệu. Vì sao `epoll` scale tốt hơn `select`?"
  options:
    - "`epoll` tạo một thread cho mỗi kết nối nên song song hơn"
    - "`epoll` chép dữ liệu từ kernel nhanh hơn cho từng kết nối"
    - "Đăng ký fd một lần, chỉ trả fd sẵn sàng thay vì duyệt hết"
    - "`select` chỉ dùng được cho file, không dùng cho socket"
  answer: 2
  why: "Chi phí của `select` tăng O(n) theo số fd mỗi lần gọi (và giới hạn 1024); `epoll_ctl` đăng ký một lần, `epoll_wait` chỉ trả fd sẵn sàng. Nó không làm từng request nhanh hơn."
  wrong:
    - "`epoll` làm điều ngược lại: một thread theo dõi hàng nghìn kết nối, không tạo thread cho từng cái."
    - "`epoll` chỉ báo fd nào sẵn sàng; dữ liệu vẫn đọc bằng `read()` với tốc độ như cũ."
    - "`select` dùng cho socket từ lâu; điểm yếu của nó là duyệt hết fd mỗi lần gọi và giới hạn 1024 fd."
---

## Trả lời ngắn

**Blocking** ngủ chờ dữ liệu, **non-blocking** hỏi lại, **multiplexing** một thread chờ nhiều kết nối, **async** được báo khi xong. **epoll** chỉ trả **kết nối đã có dữ liệu**.

```mermaid
sequenceDiagram
  participant V as Virtual thread
  participant J as JDK poller
  participant K as Kernel epoll
  V->>J: read socket, chưa có dữ liệu
  J->>K: đăng ký fd một lần
  Note over V: unmount, nhả carrier thread
  K-->>J: chỉ trả fd sẵn sàng
  J-->>V: mount lại, đọc tiếp
```





**3 ý phải nói:**

1. Bốn mô hình chờ dữ liệu khác nhau.
2. epoll đăng ký một lần, trả fd sẵn sàng.
3. Virtual thread chạy trên nền epoll.

## 1. Bốn mô hình khác nhau thế nào?

Giống chờ đồ ăn: đứng chờ ở quầy (blocking), chốc chốc ra hỏi (non-blocking), một người trông nhiều quầy (multiplexing), để số điện thoại cho quán gọi (async).

| Mô hình | Khi chưa có dữ liệu | Ví dụ |
|---|---|---|
| Blocking | thread ngủ trong `read` | `InputStream` cổ điển |
| Non-blocking | nhận `EAGAIN`, hỏi lại | socket non-blocking |
| Multiplexing | một thread chờ nhiều fd | `epoll`, NIO, Netty |
| Async | kernel báo khi xong | `io_uring` |

## 2. Vì sao epoll scale tốt hơn select?

10.000 kết nối mà chỉ 50 có dữ liệu:

- `select` mỗi lần phải **duyệt cả 10.000**, tối đa 1024 fd.
- `epoll` **đăng ký một lần**, `epoll_wait` **chỉ trả 50** cái sẵn sàng.

epoll không làm một request nhanh hơn; nó giúp **ít thread phục vụ nhiều kết nối**.

## 3. Virtual thread liên quan gì?

Virtual thread (Java 21) đọc socket chưa có dữ liệu thì JDK đăng ký với epoll và **tạm cất virtual thread đi**, trả thread thật cho việc khác. Code vẫn viết kiểu blocking dễ đọc mà scale như Netty.

## Câu hỏi nối tiếp

- **Có virtual thread thì còn cần WebFlux?** Ít cần để scale I/O; reactive vẫn hữu ích cho streaming có kiểm soát tốc độ.
- **`select` giới hạn bao nhiêu fd?** 1024; epoll theo `ulimit -n`.
- **Bẫy:** "Java NIO là async I/O." NIO selector là multiplexing trên non-blocking I/O, không phải async.
