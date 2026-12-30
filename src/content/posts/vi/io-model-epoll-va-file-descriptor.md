---
title: "I/O model: blocking, non-blocking, epoll và file descriptor"
description: "Đọc một file 20 MB mất 7 giây, thêm một lớp buffer thì còn vài mili giây. Từ đó xem một thread làm gì trong lúc chờ, epoll giúp một thread trông hàng nghìn kết nối ra sao, và chọn giữa Tomcat, WebFlux với virtual thread."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [io-model, epoll, file-descriptor, java-nio, page-cache, c10k]
---

> Cụm bài **Hệ điều hành cho backend**: [1. Kernel, process và thread](/posts/he-dieu-hanh-kernel-process-thread) · [2. Bộ nhớ ảo và page cache](/posts/bo-nho-ao-page-cache-va-jvm) · **3. I/O model và epoll**

:::summary
Phần lớn thời gian của một request là chờ, nên điều quyết định sức chịu của server là thread làm gì trong lúc chờ. Service chủ yếu gọi database thì cứ viết code tuần tự và bật virtual thread. Chọn event loop thì phải chắc không có lệnh nào chặn nó, vì một lệnh chặn là đứng cả nghìn kết nối.
:::

::::sheet
### Thời gian chờ I/O và lệnh đo trên Linux
I/O là việc đọc ghi đĩa hoặc mạng qua kernel. Thời gian chờ thường dài hơn nhiều so với một system call.

- CPU: `top`, `vmstat 1` (cột `r`, `cs`)
- Memory: `free -m`, tìm OOM killer trong `dmesg`
- Disk: `iostat -x 1` (`r_await`, `w_await`)
- Network: `ss -s`, `nstat` (retransmit)

### Blocking I/O, multiplexing và asynchronous I/O
Mỗi lần đọc phải chờ dữ liệu tới kernel rồi chép sang ứng dụng. Các mô hình khác nhau ở bước chặn thread. Blocking và multiplexing đều là synchronous.

| Mô hình | Chờ dữ liệu | Ví dụ |
| --- | --- | --- |
| Blocking | Chặn | JDBC, `InputStream.read()` |
| Multiplexing | Chặn ở `epoll_wait`, nhiều fd | Netty, Nginx, Redis |
| Asynchronous | Không chặn bước nào | `io_uring` |

### I/O multiplexing với epoll
**I/O multiplexing** cho một thread theo dõi nhiều socket cùng lúc. Với **epoll**, mỗi file descriptor (fd) chỉ đăng ký một lần và `epoll_wait` chỉ trả về fd đã sẵn sàng, nên không phải duyệt cả danh sách.

```mermaid
flowchart TD
  A["epoll_ctl: đăng ký fd một lần"] --> B["epoll_wait: ngủ"]
  B --> C["Kernel: socket 7, 42 có dữ liệu"]
  C --> D["Chỉ trả fd sẵn sàng"]
  D --> E["Xử lý rồi quay lại chờ"]
  E --> B
```

### Thread chạy code trong Tomcat, Netty và virtual thread
Trên Linux cả ba đều dùng epoll, chỉ khác thread chạy code. Mặc định Tomcat giữ 8.192 kết nối nhưng chỉ xử lý 200 request cùng lúc. Khi bật virtual thread, giới hạn tiếp theo là connection pool.

- Tomcat: code chạy trên worker pool, request 201 chờ worker rảnh
- Netty: handler chạy ngay trên event loop
- Lệnh chặn trên event loop làm mọi kết nối của nó phải chờ
- Virtual thread: nhường thread thật trong lúc chờ mạng

### Page cache, fsync và lỗi Too many open files
Khi `write()` thành công, dữ liệu mới vào **page cache** trong RAM, phải gọi **fsync** mới chắc xuống đĩa. Lỗi "Too many open files" là do giới hạn thấp hoặc quên đóng file, kết nối.

```java
// 20 MB: ~7 giây, một system call mỗi byte
new FileInputStream(f).read();
// ~10 ms: đọc theo khối
new BufferedInputStream(new FileInputStream(f));
```

### Ghi nhớ
- Sức chịu tải phụ thuộc vào việc thread làm gì khi chờ.
- epoll chỉ trả về những fd đã sẵn sàng.
- Hệ thống ghi nhiều thường ghi nối tiếp vì nhanh hơn ghi ngẫu nhiên.
- Dữ liệu từ `write()` chỉ chắc chắn xuống đĩa sau `fsync`.
### Điểm phỏng vấn
- Port 8080 có giới hạn 65.535 kết nối không? → Không, giới hạn là fd, bộ nhớ, thread.
- Tomcat có 200 thread thì request 201 ra sao? → Vẫn được nhận và chờ worker rảnh.
- `write()` xong thì mất điện, dữ liệu còn không? → Có thể mất vì mới vào page cache.
### Lỗi thường gặp
- Gọi `read()` không qua buffer, tốn một system call mỗi byte.
- Thấy `%wa` (iowait) cao rồi tưởng CPU đang bận.
- Tăng ulimit để chữa rò rỉ file descriptor.
::::

Một service đọc file 20 MB rồi đếm số byte. File đã nằm sẵn trong RAM, vậy mà mất 7 giây. Đồng nghiệp sửa hai dòng, còn khoảng 10 ms.

```java
// Chậm: mỗi read() là một lần vào kernel. 20 MB ~ 7 s
try (var in = new FileInputStream(path)) {
    int b;
    while ((b = in.read()) != -1) count++;
}

// Nhanh: đọc khối 64 KB. 20 MB ~ 10 ms
try (var in = new BufferedInputStream(new FileInputStream(path), 64 * 1024)) {
    byte[] buf = new byte[64 * 1024];
    int n;
    while ((n = in.read(buf)) != -1) count += n;
}

// Gọn nhất khi chỉ cần chuyển dữ liệu
try (var in = Files.newInputStream(path)) { in.transferTo(out); }
```

Với `FileInputStream`, mỗi lần `read()` là một lần vào kernel xin một byte. Mỗi lần chưa tới một micro giây, nhưng 20 MB là gần 21 triệu lần. Đọc khối 64 KB thì chỉ còn vài trăm lần. Ghi bằng `write(int)` cũng vậy.

## Blocking I/O, non-blocking I/O và epoll

**Với mạng và database, chương trình gọi ít mà chờ lâu. `epoll` nhận cả danh sách kết nối và chỉ báo cái đã có dữ liệu.**

Một vòng đi về trong cùng datacenter mất 0,1 tới 0,5 ms, một câu query có thể vài chục ms. Lúc đó CPU không có gì để làm cho request này.

```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["Card mạng nhận gói"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop xử lý fd sẵn sàng"]
```

| Cách chờ | Làm gì | Đánh đổi |
| --- | --- | --- |
| Blocking | Thread đứng chờ | Dễ viết, nhưng mỗi kết nối giữ một thread, mà thread thật thì có hạn |
| Non-blocking | Hỏi liên tục "có dữ liệu chưa" | Tốn CPU vô ích |
| `select`, `poll` | Giao danh sách cho kernel, mỗi lần hỏi xem lại cả danh sách | 10.000 kết nối mà chỉ 5 cái có việc vẫn phải duyệt 10.000 |
| `epoll` (Linux) | Đăng ký mỗi kết nối một lần, mỗi lần hỏi chỉ nhận cái đã sẵn sàng | |

Trên Linux, Redis, Nginx, Netty và Tomcat hiện nay đều dùng `epoll`.

## Thread chạy code trong Tomcat, Netty và virtual thread

**Các framework đều dùng `epoll`, khác nhau ở chỗ thread nào chạy code của bạn khi đã có dữ liệu.**

| Kiểu | Thread chạy code | Hợp với | Giới hạn |
| --- | --- | --- | --- |
| Tomcat | Pool 200 thread | Service CRUD bình thường | Giữ 8.192 kết nối nhưng cùng lúc chỉ xử lý 200 request. Thiếu khi hàng nghìn request cùng chờ API chậm |
| Netty, WebFlux | Vài thread trông kết nối (event loop) | Gateway, streaming | Code không được chặn thread: một câu JDBC 500 ms làm mọi kết nối chung thread phải chờ |
| Virtual thread | Viết như blocking, không giữ thread thật trong lúc chờ | Service chủ yếu gọi database và HTTP | Connection pool, HikariCP mặc định 10 kết nối |

Với service chủ yếu gọi database và HTTP, mình chọn virtual thread trước, bật bằng `spring.threads.virtual.enabled=true`.

Connection pool nhỏ giữ cho database không quá tải, miễn là đã đặt thời gian chờ tối đa khi xin kết nối. Đừng tăng pool lên hàng trăm chỉ vì giờ có nhiều thread.

## Page cache và fsync khi ghi file

**`write()` báo thành công khi dữ liệu mới vào RAM của kernel (page cache). Khoảng 30 giây sau nó mới xuống đĩa.**

| Chuyện xảy ra trong lúc đó | Dữ liệu |
| --- | --- |
| Chỉ app bị tắt | Vẫn còn |
| Mất điện | Mất |

Cần chắc thì gọi `FileChannel.force(true)` và chờ đĩa trả lời. Chờ như vậy tốn, nên:

- Database gom nhiều transaction vào chung một lần.
- Kafka dựa vào bản sao trên máy khác, như trong [bài Kafka](https://steelreed.com/posts/kafka-vi-sao-nhanh-va-ben/).
- File tạm hay log thường thì không cần làm gì.

## Bài tập

### Bài 1: Handler WebFlux gọi JDBC

AI viết handler này và ghi "reactive nên chịu tải tốt". Lên production, p99 vọt lên vài giây trong khi CPU chỉ 15%. Lỗi ở đâu, chứng minh thế nào, sửa ra sao?

```java
@GetMapping("/orders/{id}")
Mono<Order> get(@PathVariable long id) {
    Order o = jdbcTemplate.queryForObject("SELECT * FROM orders WHERE id = ?", mapper, id);
    return Mono.just(o);
}
```

::::deep[Lời giải Bài 1]
`Mono.just(o)` chỉ gói một kết quả đã có. Câu JDBC phía trên chạy ngay trên event loop và chặn nó, nên mọi kết nối chung thread đó cùng chờ. CPU thấp vì các thread đều đang chờ.

Để chứng minh, thêm BlockHound vào test, nó ném lỗi ngay khi có lệnh chặn trên thread không được chặn. Hoặc cho database giả chậm 500 ms rồi đo một endpoint khác không đụng tới database: nó cũng chậm theo.

Cách sửa nhanh là chuyển câu JDBC sang một thread pool khác: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`. Nếu cả service chủ yếu gọi database thì chuyển về Spring MVC với virtual thread sẽ gọn hơn. R2DBC cũng được, khi team chịu viết reactive từ trên xuống dưới.
::::

### Bài 2: `Too many open files` sau ba ngày

Service chạy 3 ngày thì log đầy `java.io.IOException: Too many open files`, request mới lỗi hết. `ls /proc/<pid>/fd | wc -l` ra 65.536, đúng bằng giới hạn. Phần lớn là socket ở trạng thái `CLOSE_WAIT` tới API của một đối tác. Có người đề nghị tăng giới hạn. Bạn làm gì?

::::deep[Lời giải Bài 2]
Mỗi file và mỗi kết nối đang mở chiếm một số, gọi là file descriptor. `CLOSE_WAIT` nghĩa là phía đối tác đã đóng, còn phía mình chưa gọi `close()`. Kết nối rò dần từng cái cho tới khi hết số. Tăng giới hạn thì chỉ lùi sự cố thêm vài ngày.

Trong 15 phút đầu, khởi động lại từng instance để trả lại số, và đặt cảnh báo trên metric `process_files_open_files`.

Sau đó tìm chỗ gọi đối tác mà không đóng response, thường là thiếu try-with-resources hoặc bỏ dở body khi gặp mã lỗi. Dùng chung một HTTP client có pool và timeout, đừng tạo client mới cho mỗi lần gọi.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| system call | /ˈsɪstəm kɔːl/ | lời gọi vào kernel | "Every unbuffered `read()` is a system call, so reading byte by byte is painfully slow." |
| file descriptor | /faɪl dɪˈskrɪptə/ | số định danh file/socket đã mở | "Each socket consumes a file descriptor, so the fd limit caps open connections." |
| non-blocking | /nɒn ˈblɒkɪŋ/ | không chặn, trả về ngay | "A non-blocking read returns `EAGAIN` when no data is available yet." |
| I/O multiplexing | /ˈmʌltɪplɛksɪŋ/ | một thread chờ nhiều fd | "I/O multiplexing lets one thread watch tens of thousands of sockets." |
| event loop | /ɪˈvɛnt luːp/ | vòng lặp xử lý sự kiện | "Never block the event loop, or every connection on it stalls." |
| edge-triggered | /ɛdʒ ˈtrɪɡəd/ | chỉ báo khi trạng thái đổi | "With edge-triggered epoll you must drain the socket until `EAGAIN`." |
| back-pressure | /bæk ˈprɛʃə/ | chặn bớt khi quá tải | "The connection pool acts as back-pressure for virtual threads." |
| page cache | /peɪdʒ kæʃ/ | cache file trong RAM của kernel | "A successful `write()` only means the data reached the page cache." |
| durability | /ˌdjʊərəˈbɪləti/ | tính bền dữ liệu | "Durability needs an fsync, or replication to independent machines." |
| ephemeral port | /ɪˈfɛmərəl pɔːt/ | port nguồn tạm phía client | "Ephemeral port exhaustion hits the client side, not the server." |
