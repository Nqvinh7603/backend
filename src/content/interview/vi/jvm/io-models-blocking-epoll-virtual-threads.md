---
title: "Phân biệt blocking, non-blocking, multiplexing và async I/O? Vì sao epoll scale tốt hơn select?"
level: mid
access: pro
order: 230
subtopic: os-under-jvm
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits, java-virtual-threads]
---

## Trả lời ngắn

**Blocking**: thread gọi `read` và ngủ tới khi có dữ liệu. **Non-blocking**: `read` trả về ngay (`EAGAIN`), phải hỏi lại. **Multiplexing**: một thread hỏi kernel "trong hàng nghìn fd, fd nào sẵn sàng?" (`select`/`poll`/`epoll`), nền của Java NIO, Netty, Tomcat NIO. **Async**: kernel làm xong cả việc chép dữ liệu rồi báo lại (`io_uring`, IOCP). **epoll scale tốt** vì đăng ký fd một lần và **chỉ trả về fd sẵn sàng**.

## 1. I/O là gì?

Trao đổi dữ liệu với **thiết bị ngoài** (đĩa, card mạng); đọc RAM không phải I/O. Thiết bị dùng **DMA** (truy cập bộ nhớ trực tiếp) chép dữ liệu vào RAM, không chiếm CPU.

## 2. Bốn mô hình khác nhau thế nào?

| Mô hình | Thread làm gì khi chưa có dữ liệu | Ví dụ |
|---|---|---|
| Blocking | ngủ trong `read` | `InputStream` cổ điển |
| Non-blocking | nhận `EAGAIN`, tự hỏi lại | socket ở chế độ non-blocking |
| Multiplexing | một thread chờ nhiều fd cùng lúc | `select`/`poll`/`epoll`, NIO `Selector`, Netty |
| Async | không chờ, kernel báo khi đã chép xong | `io_uring`, Windows IOCP |

## 3. Vì sao epoll scale tốt hơn select?

| Tiêu chí | select/poll | epoll |
|---|---|---|
| Đăng ký | truyền cả danh sách fd mỗi lần gọi | `epoll_ctl` một lần, kernel giữ |
| Kernel kiểm tra | duyệt mọi fd, O(n) | callback đưa fd vào ready list |
| Trả về | người gọi phải duyệt hết | chỉ fd sẵn sàng |
| Giới hạn | `select` tối đa 1024 fd | theo `ulimit -n` |

10.000 kết nối mà chỉ 50 có dữ liệu: `select` duyệt 10.000 fd mỗi vòng, `epoll_wait` chỉ trả 50. Chi phí là **O(số sự kiện)** thay vì O(tổng fd).

## 4. Virtual thread viết code blocking mà vẫn chạy trên epoll?

Java 21: virtual thread đọc socket chưa có dữ liệu thì JDK đăng ký fd với poller (epoll trên Linux) và **unmount** virtual thread khỏi carrier; epoll báo sẵn sàng thì nó được chạy tiếp. Code vẫn viết kiểu blocking, nhưng số carrier thread chỉ bằng số core. Chi tiết ở câu [Virtual thread giúp gì, không giúp gì](/interview/concurrency/java-virtual-threads/).

## Tóm tắt

- Blocking ngủ; non-blocking hỏi lại; multiplexing chờ nhiều fd; async được báo khi xong.
- epoll: đăng ký một lần, chỉ trả fd sẵn sàng.
- Virtual thread = code blocking trên nền epoll.
- Non-blocking không làm một request nhanh hơn; nó giúp ít thread cho nhiều kết nối.

## Câu hỏi nối tiếp

- **Vì sao bọc `FileInputStream` bằng `BufferedInputStream`?** Mỗi `read()` một byte là một system call (chuyển user/kernel mode, hàng trăm ns); buffer đọc khối 8 KB, giảm syscall hàng nghìn lần.
- **Có virtual thread thì còn cần WebFlux?** Ít cần cho mục đích scale I/O; reactive vẫn hữu ích cho backpressure và streaming.
- **Virtual thread có giới hạn gì với I/O?** File I/O trên Linux không có epoll thật, JDK tạm tăng carrier; `synchronized` quanh I/O gây pinning ở Java 21 (đã sửa ở Java 24).
- **Bẫy:** "Java NIO là async I/O." NIO selector là multiplexing trên non-blocking I/O; `AsynchronousFileChannel` trên Linux thực ra dùng thread pool.

::::deep[epoll edge-triggered và level-triggered]
- **Level-triggered** (mặc định): epoll báo chừng nào fd còn dữ liệu chưa đọc.
- **Edge-triggered**: chỉ báo khi trạng thái thay đổi; phải đọc tới `EAGAIN` mỗi lần, nếu không sẽ bỏ lỡ dữ liệu.
- Netty có epoll native transport, dùng thẳng epoll thay vì đi qua NIO `Selector`.
::::
