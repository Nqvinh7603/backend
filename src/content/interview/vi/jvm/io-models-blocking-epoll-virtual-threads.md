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

Bốn cách khác nhau ở chỗ thread làm gì khi chưa có dữ liệu. epoll scale tốt vì chỉ trả về những kết nối đã có dữ liệu.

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

## 1. Gọi `read()` khi phía kia chưa gửi gì

Chưa có byte nào tới, và bốn mô hình rẽ ra ở đúng lúc này:

| Mô hình | Khi chưa có dữ liệu | Ví dụ |
|---|---|---|
| Blocking | thread ngủ trong `read` | `InputStream` cổ điển |
| Non-blocking | nhận `EAGAIN`, hỏi lại | socket non-blocking |
| Multiplexing | một thread chờ nhiều fd | `epoll`, NIO, Netty |
| Async | kernel báo khi xong | `io_uring` |

Blocking dễ viết nhất nhưng mỗi kết nối chiếm một thread, nên server đông kết nối dùng multiplexing.

## 2. 10.000 kết nối, 50 cái có dữ liệu

`select` chỉ nhận tối đa 1.024 fd mỗi lần gọi, 10.000 kết nối là không vừa. `poll` bỏ được giới hạn này, nhưng lần nào cũng duyệt đủ 10.000 mục.

Với `epoll`, mỗi fd đăng ký một lần bằng `epoll_ctl`, sau đó `epoll_wait` trả về đúng 50 cái sẵn sàng. Từng request không nhanh hơn, nhưng một thread trông được cả 10.000 kết nối.

## 3. Virtual thread viết kiểu blocking, chạy trên epoll

Từ Java 21, virtual thread đọc socket chưa có dữ liệu thì JDK đăng ký fd với epoll, cất virtual thread đi và trả thread thật cho việc khác. Dữ liệu tới thì nó chạy tiếp. Code vẫn tuần tự mà giữ được nhiều kết nối như Netty.

## Câu hỏi nối tiếp

- **Có virtual thread thì còn cần WebFlux?** Ít cần để scale I/O; reactive vẫn hữu ích cho streaming có kiểm soát tốc độ.
- **epoll có giới hạn 1.024 fd không?** Không, số fd theo `ulimit -n` của process.
- **Bẫy:** Gọi Java NIO là async I/O thì sai mô hình. Selector chỉ báo socket nào đọc được, thread vẫn phải tự đọc: đó là multiplexing.
