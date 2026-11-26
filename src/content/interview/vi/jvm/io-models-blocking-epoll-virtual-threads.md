---
title: "Phân biệt blocking, non-blocking, multiplexing và async I/O? Vì sao epoll scale tốt hơn select?"
level: mid
access: pro
order: 60
tags: [io, epoll, nio, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [file-descriptor-too-many-open-files, tomcat-threads-connections-limits]
---

## Trả lời ngắn

I/O là trao đổi dữ liệu giữa CPU/RAM với thiết bị ngoài (đĩa, card mạng); đọc RAM không phải I/O, và thiết bị dùng DMA để chép dữ liệu vào RAM mà không chiếm CPU. Blocking: thread gọi `read` và ngủ tới khi có dữ liệu. Non-blocking: `read` trả về ngay (`EAGAIN`), phải hỏi lại. Multiplexing: một thread hỏi kernel "trong hàng nghìn fd, fd nào sẵn sàng?" (`select`/`poll`/`epoll`), đây là nền của Java NIO, Netty, Tomcat NIO connector. Async: kernel làm xong cả việc chép dữ liệu rồi báo lại (`io_uring`, Windows IOCP). epoll scale tốt vì đăng ký fd một lần và chỉ trả về fd sẵn sàng, chi phí O(số sự kiện) thay vì O(tổng fd).

## Giải thích sâu

| | select/poll | epoll |
|---|---|---|
| Đăng ký | truyền toàn bộ danh sách fd mỗi lần gọi | `epoll_ctl` một lần, kernel giữ |
| Kernel kiểm tra | duyệt mọi fd, O(n) | callback đưa fd vào ready list |
| Trả về | người gọi lại phải duyệt hết | chỉ fd sẵn sàng |
| Giới hạn | `select` tối đa 1024 fd | theo `ulimit -n` |

Với 10.000 kết nối nhưng chỉ 50 có dữ liệu, `select` duyệt 10.000 fd mỗi vòng, `epoll_wait` chỉ trả 50.

### Vì sao bọc FileInputStream bằng BufferedInputStream
Mỗi `read()` một byte của `FileInputStream` là một system call (chuyển user/kernel mode, hàng trăm ns). `BufferedInputStream` đọc một khối 8 KB rồi phục vụ từ bộ nhớ, giảm số syscall hàng nghìn lần.

### Virtual thread chạy code blocking trên epoll thế nào
Với Java 21, khi virtual thread gọi socket `read` chưa có dữ liệu, JDK chuyển socket sang non-blocking, đăng ký fd với poller (epoll trên Linux), rồi **unmount** virtual thread khỏi carrier thread (stack được lưu vào heap). Khi epoll báo sẵn sàng, virtual thread được lên lịch lại trên một carrier trong `ForkJoinPool`. Lập trình viên viết code blocking quen thuộc, nhưng số carrier thread chỉ bằng số core.

Lưu ý: file I/O trên Linux không có epoll thật, JDK tạm tăng carrier; `synchronized` quanh I/O gây pinning ở Java 21 (đã sửa ở Java 24).

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: epoll edge-triggered vs level-triggered; Netty dùng epoll native transport.
- Nối tiếp: "Reactive (WebFlux) còn cần không khi có virtual thread?" → ít cần cho mục đích scale I/O; reactive vẫn hữu ích cho backpressure và streaming.
- Non-blocking không có nghĩa nhanh hơn với một request; lợi ích là ít thread hơn cho nhiều kết nối.
- **Hiểu lầm thường gặp:** "Java NIO là async I/O". NIO selector là multiplexing trên non-blocking I/O; `AsynchronousFileChannel` trên Linux thực ra dùng thread pool.
