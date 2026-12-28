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
### I/O tốn ở đâu
**I/O** là trao đổi dữ liệu với bên ngoài (đĩa, mạng) qua kernel. Chờ thiết bị lâu hơn system call hàng nghìn lần, nên điều quyết định là **thread làm gì khi chờ**.

- CPU: `top`, `vmstat 1` (cột `r`, `cs`)
- Memory: `free -m`, tìm OOM killer trong `dmesg`
- Disk: `iostat -x 1` (`r_await`, `w_await`)
- Network: `ss -s`, `nstat` (retransmit)

### Năm mô hình I/O
Một lần đọc có hai pha: **chờ dữ liệu** tới kernel, rồi **chép** sang ứng dụng. Các mô hình khác nhau ở pha nào chặn thread; bốn cái đầu vẫn là synchronous.

| Mô hình | Chờ dữ liệu | Ví dụ |
| --- | --- | --- |
| Blocking | Chặn | JDBC, `InputStream.read()` |
| Multiplexing | Chặn ở `epoll_wait`, nhiều fd | Netty, Nginx, Redis |
| Asynchronous | Không chặn cả hai pha | `io_uring` |

### Vì sao epoll thắng
**Multiplexing** là một thread hỏi kernel "trong N socket, cái nào có dữ liệu?". **`epoll`** đăng ký fd một lần, `epoll_wait` chỉ trả fd sẵn sàng: chi phí theo số fd sẵn sàng, không theo tổng.

```mermaid
flowchart TD
  A["epoll_ctl: đăng ký fd một lần"] --> B["epoll_wait: ngủ"]
  B --> C["Kernel: socket 7, 42 có dữ liệu"]
  C --> D["Chỉ trả fd sẵn sàng"]
  D --> E["Xử lý rồi quay lại chờ"]
  E --> B
```

### Tomcat, Netty và virtual thread
Cả ba dựa trên epoll, khác ở chỗ code chạy trên thread nào. Tomcat giữ **8.192 kết nối** nhưng chỉ xử lý **200 request** cùng lúc; virtual thread dời giới hạn đó sang connection pool.

- Tomcat: worker pool, request 201 chờ worker rảnh
- Netty: handler chạy trên event loop
- Event loop: một lệnh chặn làm đứng cả loop
- Virtual thread: JDK đăng ký fd với epoll, park, unpark

### Đĩa, fsync và file descriptor
`write()` thành công chỉ nghĩa là dữ liệu vào **page cache**; muốn bền phải **`fsync`** hoặc replication. "Too many open files" là limit thấp hoặc **rò rỉ fd**.

```java
// 20 MB: ~7 giây, một system call mỗi byte
new FileInputStream(f).read();
// ~10 ms: đọc theo khối
new BufferedInputStream(new FileInputStream(f));
```

### Ghi nhớ
- Quyết định là thread làm gì khi chờ thiết bị.
- epoll chỉ trả fd sẵn sàng, chi phí theo số đó.
- Hệ thống ghi nhiều đều append: tuần tự nhanh hơn hẳn.
- `write()` chưa bền cho tới khi `fsync`.
### Điểm phỏng vấn
- Server port 8080 giới hạn 65.535 kết nối? → Không; giới hạn là fd, bộ nhớ, thread.
- Request 201 trên Tomcat 200 thread? → Được nhận, chờ worker rảnh.
- `write()` xong mất điện? → Có thể mất; chỉ mới vào page cache.
### Lỗi thường gặp
- `read()` không buffer: một system call mỗi byte.
- Thấy `%wa` (iowait) cao tưởng CPU đang bận.
- Tăng ulimit để chữa rò rỉ file descriptor.
::::

Một service đọc file 20 MB rồi đếm số byte. File đã nằm sẵn trong RAM vì vừa được ghi xong, vậy mà mất 7 giây. Đồng nghiệp sửa hai dòng, còn khoảng 10 ms.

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

`FileInputStream` không giữ gì cho bạn. Mỗi lần `read()` là một lần chuyển sang kernel, xin một byte, rồi quay về. Một lần như vậy chưa tới một micro giây, nhưng 20 MB là gần 21 triệu lần. Đọc từng khối 64 KB thì chỉ còn vài trăm lần. Ghi cũng y như thế với `write(int)`.

## Một cuộc gọi, phần lớn là chờ

Ví dụ trên tệ vì gọi kernel quá nhiều. Với mạng và database thì ngược lại, gọi rất ít mà chờ rất lâu. Một vòng đi về trong cùng datacenter mất 0,1 tới 0,5 ms, một câu query có thể vài chục ms. Trong khoảng đó CPU chẳng có gì để làm cho request này.

Cách cũ là để thread đứng chờ. Dễ viết, dễ đọc, nhưng mỗi kết nối giữ một thread, mà thread thật thì có hạn. Cách thứ hai là hỏi liên tục "có dữ liệu chưa", tốn CPU vô ích.

Cách thứ ba là giao cả danh sách cho kernel: đây là 10.000 kết nối, cái nào có dữ liệu thì báo. Trên Linux nó tên là `epoll`. Bạn đăng ký mỗi kết nối một lần, và mỗi lần hỏi chỉ nhận về những cái đã sẵn sàng.

```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["Card mạng nhận gói"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop xử lý fd sẵn sàng"]
```

Đời trước của nó, `select` và `poll`, phải xem lại cả danh sách mỗi lần hỏi, nên 10.000 kết nối mà chỉ 5 cái có việc thì vẫn phải duyệt 10.000. Redis, Nginx, Netty đều đứng trên `epoll`, và Tomcat bây giờ cũng vậy.

## Code của bạn chạy trên thread nào

Đã cùng dùng `epoll` thì các framework khác nhau ở bước sau: có dữ liệu rồi, ai chạy code của bạn?

Tomcat giao cho một pool 200 thread. Nó giữ được 8.192 kết nối, nhưng cùng lúc chỉ xử lý 200 request, request thứ 201 đứng đợi. Với một service CRUD bình thường, chừng đó là đủ. Nó thiếu khi hàng nghìn request cùng chờ một API chậm.

Netty, và WebFlux chạy trên nó, cho code của bạn chạy ngay trên vài thread đang trông kết nối, gọi là event loop. Rất ít thread mà giữ được rất nhiều kết nối, hợp với gateway hay streaming. Điều kiện là không ai được chặn. Một câu JDBC 500 ms ở đó thì mọi kết nối chung thread cùng đứng.

Virtual thread cho bạn viết như cách cũ mà không giữ thread thật trong lúc chờ. Bật bằng `spring.threads.virtual.enabled=true`. Với service chủ yếu gọi database và gọi HTTP, mình chọn cách này trước. Mức trần 200 mất đi, và chỗ chật tiếp theo là connection pool, HikariCP mặc định 10 kết nối. Vậy là tốt, vì database cần được che chắn, miễn là đã đặt thời gian chờ tối đa khi xin kết nối. Đừng tăng pool lên hàng trăm chỉ vì giờ có nhiều thread.

## Ghi xong chưa chắc đã nằm trên đĩa

Còn một kiểu chờ mà nhiều người không biết là mình đã bỏ qua. `write()` trả về thành công khi dữ liệu mới vào RAM của kernel, gọi là page cache. Khoảng 30 giây sau nó mới xuống đĩa. App chết thì không sao, còn mất điện trong lúc đó là mất.

Cần chắc thì gọi `FileChannel.force(true)` và chờ đĩa trả lời. Chờ như vậy tốn, nên database gom nhiều transaction vào chung một lần. Kafka thì chọn cách khác, dựa vào bản sao trên máy khác, như trong [bài Kafka](https://steelreed.com/posts/kafka-vi-sao-nhanh-va-ben/). Với file tạm hay log thường thì không cần làm gì cả.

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
`Mono.just(o)` chỉ gói một kết quả đã có. Câu JDBC phía trên chạy ngay trên event loop và chặn nó, nên mọi kết nối chung thread đó cùng chờ. CPU thấp vì ai cũng đang đợi.

Để chứng minh, thêm BlockHound vào test, nó ném lỗi ngay khi có lệnh chặn trên thread không được chặn. Hoặc cho database giả chậm 500 ms rồi đo một endpoint khác không đụng tới database: nó cũng chậm theo.

Sửa nhanh là đẩy sang chỗ khác: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`. Nếu cả service chủ yếu gọi database thì chuyển về Spring MVC với virtual thread sẽ gọn hơn. R2DBC cũng được, khi team chịu viết reactive từ trên xuống dưới.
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
