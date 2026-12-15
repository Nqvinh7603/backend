---
title: "I/O model: blocking, non-blocking, epoll và file descriptor"
description: "I/O chạy thế nào từ system call tới DMA và interrupt, bốn nhóm nút thắt và cách đo, năm mô hình I/O của Unix, select/poll/epoll, Java NIO, Tomcat, Netty, virtual thread, I/O tuần tự và ngẫu nhiên, fsync, và lỗi Too many open files."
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
```mermaid
flowchart LR
    B["epoll_ctl ADD socket"] --> T["Interest set"]
    N["Card mạng nhận gói"] -->|"callback"| R["Ready list"]
    T -.-> R
    R -->|"epoll_wait"| L["Event loop xử lý fd sẵn sàng"]
```

- Chờ thiết bị lâu hơn system call hàng nghìn lần; điều quyết định là **thread làm gì khi chờ**.
- `epoll` đăng ký fd một lần, `epoll_wait` chỉ trả fd sẵn sàng: chi phí theo số fd sẵn sàng, không theo tổng.
- Tomcat giữ 8.192 kết nối nhưng chỉ xử lý 200 request cùng lúc; virtual thread dời giới hạn sang connection pool.
- Event loop phục vụ nhiều kết nối bằng ít thread, nhưng một lệnh chặn làm đứng cả loop.
- `write()` thành công chỉ nghĩa là dữ liệu vào page cache; muốn bền phải `fsync` hoặc replication.

**Đọc tiếp nếu:** bạn chọn giữa Tomcat, WebFlux và virtual thread, hoặc từng gặp `Too many open files`.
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

## 1. Vấn đề

Service đọc file 20 MB bằng `FileInputStream.read()` từng byte mất **7 giây**, dù file đã trong page cache; đọc khối 64 KB mất **10 ms**. Cùng service, một handler WebFlux gọi JDBC: p99 vọt lên vài giây trong khi CPU chỉ 15%.

## 2. Ý chính

System call tốn dưới một tới vài µs; đọc ngẫu nhiên HDD 5–10 ms, round-trip trong datacenter 0,1–0,5 ms. Phần lớn thời gian của request là **chờ**, nên cách chờ quyết định server chịu 200 hay 50.000 kết nối.

Đọc mạng có hai pha: chờ dữ liệu tới kernel, rồi chép sang ứng dụng. Các mô hình khác nhau ở pha nào chặn thread.

| Mô hình | Pha chờ | Ví dụ |
| --- | --- | --- |
| Blocking | chặn thread | `InputStream.read()`, JDBC |
| Non-blocking | trả `EAGAIN` ngay, tự hỏi lại | socket `O_NONBLOCK` |
| Multiplexing | một thread chờ **nhiều** fd ở `epoll_wait` | Java NIO, Netty, Nginx, Redis |
| Signal-driven | kernel gửi `SIGIO` khi có dữ liệu; pha chép vẫn chặn | hiếm dùng, chủ yếu UDP |
| Asynchronous | kernel chép xong mới báo | `io_uring`, Windows IOCP |

`select` và `poll` duyệt cả N fd mỗi lần (O(N)); **epoll** đăng ký một lần bằng `epoll_ctl` và chỉ trả fd sẵn sàng. macOS dùng `kqueue`.

### 2.1 Tomcat, Netty hay virtual thread?

Cả ba dựa trên epoll, khác ở chỗ code của bạn chạy trên thread nào.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tomcat NIO, pool 200 worker | service CRUD, code blocking quen thuộc | hàng nghìn request cùng chờ I/O chậm |
| Netty, WebFlux (event loop) | gateway, streaming, kết nối giữ lâu | handler gọi JDBC, `block()`, đọc file lớn |
| Virtual thread (`spring.threads.virtual.enabled=true`) | code blocking, nhiều request chờ DB hay HTTP | việc thuần CPU |

Với virtual thread, giới hạn 200 worker dời sang connection pool (HikariCP mặc định 10): back-pressure đúng chỗ, miễn có timeout khi lấy kết nối.

## 3. Trong Java

Không buffer là một system call cho mỗi byte.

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

Ghi cũng vậy: `OutputStream.write(int)` không buffer là một syscall mỗi byte. Ngôn ngữ khác: Go dùng `bufio.Reader`; Node.js stream đã đọc theo khối.

::::deep[File descriptor, giới hạn kết nối và fsync]
- Mỗi socket, file, pipe là một **file descriptor**. Soft `ulimit -n` hay là 1024 trong shell; systemd lấy `LimitNOFILE`. HotSpot mặc định nâng soft limit lên bằng hard limit khi khởi động, nên với JVM con số đáng nhìn thường là hard limit. Đếm: `ls /proc/<pid>/fd | wc -l`.
- Kết nối TCP rảnh tốn vài tới vài chục KB; với Java truyền thống, số thread chạm giới hạn trước số kết nối.
- `write()` chép vào page cache, đánh dấu dirty rồi trả về; kernel flush sau khoảng 30 giây. Mất điện trước đó là mất dữ liệu "đã ghi thành công". `FileChannel.force(true)` ép xuống đĩa; database gom nhiều transaction vào một lần fsync (**group commit**).
- Đọc tuần tự nhanh hơn ngẫu nhiên hàng trăm lần trên HDD, hàng chục lần trên NVMe khi đọc từng cái: vì thế Kafka, WAL, redo log đều append.
- `%wa` (iowait) cao là CPU **rảnh** trong khi có I/O chờ, không phải CPU bận; `%util` gần 100% trên NVMe chưa chắc bão hoà, nhìn `await` và `aqu-sz`.
::::

## 4. Làm việc với AI

**Giao cho AI:** chuyển code I/O sang buffer, test BlockHound bắt lệnh chặn trong event loop.

**Tự kiểm trong code AI viết:**

- [ ] Không có `read()` hay `write(int)` từng byte trên stream không buffer.
- [ ] Handler WebFlux không gọi JDBC, `Thread.sleep`, `block()`; việc chặn đẩy sang `Schedulers.boundedElastic()`.
- [ ] Stream, socket, file đóng bằng try-with-resources.
- [ ] Bật virtual thread thì connection pool có timeout lấy kết nối.
- [ ] Dữ liệu cần bền gọi `force(true)` hoặc dựa vào replication có chủ đích.

## 5. Bài tập

### Bài 1: Duyệt handler WebFlux

AI viết handler dưới, mô tả "reactive nên chịu tải tốt". Tìm lỗi, nêu cách chứng minh, sửa.

```java
@GetMapping("/orders/{id}")
Mono<Order> get(@PathVariable long id) {
    Order o = jdbcTemplate.queryForObject("SELECT * FROM orders WHERE id = ?", mapper, id);
    return Mono.just(o);
}
```

::::deep[Lời giải Bài 1]
JDBC là blocking: lệnh chạy ngay trên event loop của Netty. Mỗi event loop phục vụ hàng nghìn kết nối, nên một query chậm 500 ms làm đứng **mọi** kết nối gắn với loop đó. Dấu hiệu: p99 vọt lên, CPU thấp.

Chứng minh: BlockHound trong test ném lỗi ngay khi có lệnh chặn trên thread non-blocking; hoặc load test với DB giả chậm 500 ms, so p99 của endpoint khác cùng service.

Sửa: `Mono.fromCallable(() -> jdbcTemplate.queryForObject(...)).subscribeOn(Schedulers.boundedElastic())`; tốt hơn là dùng R2DBC, hoặc chuyển service sang Spring MVC + virtual thread nếu phần lớn là gọi DB.
::::

### Bài 2: Đọc sự cố `Too many open files`

Service chạy 3 ngày thì log đầy `java.io.IOException: Too many open files`, request mới lỗi hết. `ls /proc/<pid>/fd | wc -l` ra 65.536, đúng bằng hard limit; phần lớn là socket ở trạng thái `CLOSE_WAIT` tới một API đối tác. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `CLOSE_WAIT` nghĩa là đối tác đã đóng kết nối nhưng **phía mình chưa `close()`**: response không được đọc hết hoặc stream không đóng, nên socket rò dần tới hết fd. Tăng `ulimit` chỉ lùi giờ chết.
- **15 phút:** restart từng instance (rolling) để giải phóng fd; đặt alert theo số fd.
- **Sửa gốc:** tìm chỗ gọi đối tác không đóng response (thiếu try-with-resources, không đọc hết body); dùng một HTTP client dùng chung có connection pool và timeout; theo dõi `process_files_open_files` trong metric.
::::

## Tóm tắt

- Phần lớn thời gian request là chờ; cách chờ quyết định số kết nối chịu được.
- epoll chỉ trả fd sẵn sàng; Netty, Tomcat NIO, virtual thread đều dựa trên nó.
- Event loop không được chặn; JDBC trong WebFlux làm đứng cả loop.
- Đọc ghi luôn có buffer; không buffer là một syscall mỗi byte.
- `write()` chỉ tới page cache; muốn bền phải `fsync` hoặc replication.

Đọc thêm: [ExecutorService, thread pool và virtual thread](/posts/executorservice-va-virtual-thread).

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
